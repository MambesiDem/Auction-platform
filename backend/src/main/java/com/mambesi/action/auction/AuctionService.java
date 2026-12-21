package com.mambesi.action.auction;
import com.mambesi.action.bid.*;
import com.mambesi.action.user.*;
import com.mambesi.action.order.*;
import com.mambesi.action.payment.*;
import com.mambesi.action.delivery.*;
import com.mambesi.action.notification.EmailService;
import com.mambesi.action.common.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import java.util.*;
import com.mambesi.action.seller.SellerProfile;
import com.mambesi.action.seller.SellerProfileService;
import com.mambesi.action.seller.SellerAccess;
@Service
public class AuctionService {
    @jakarta.persistence.PersistenceContext private jakarta.persistence.EntityManager entityManager;
    private final AuctionRepository auctions;
    private final UserRepository users;
    private final BidRepository bids;
    private final PaymentRepository payments;
    private final DeliveryRepository deliveries;
    private final OrderService orders;
    private final RunnerUpOfferRepository offers;
    private final EmailService email;
    private final SimpMessagingTemplate messages;
    @Value("${platform.commission:0.08}")
    private double commission;
    @Value("${auction.payment-minutes:15}")
    private int paymentMinutes;
    @Value("${auction.offer-minutes:15}")
    private int offerMinutes;
    /** How many buyers get a turn to pay (the winner and the runners-up) before the seller decides. */
    @Value("${auction.max-payment-attempts:3}")
    private int maxPaymentAttempts;

    public AuctionService(AuctionRepository a,UserRepository u,BidRepository b,
                          PaymentRepository p,DeliveryRepository d,OrderService o,
                          RunnerUpOfferRepository r,EmailService e,SimpMessagingTemplate m){
        auctions=a;
        users=u;
        bids=b;
        payments=p;
        deliveries=d;
        orders=o;
        offers=r;
        email=e;
        messages=m;
    }
    @Autowired private com.mambesi.action.listing.StockService stockService;
    @Autowired private com.mambesi.action.listing.ProductListingRepository productListings;

    @Transactional
    public AuctionItem createAuction(AuctionItem a,String owner){
        return createAuction(a,owner,null,null);
    }
    /** productId, when given, is the product whose stock supplies the one unit being auctioned. */
    @Transactional
    public AuctionItem createAuction(AuctionItem a,String owner,UUID productId,UUID branchId){
        if(a.getTitle()==null || a.getTitle().isBlank() || a.getDescription()==null || a.getDescription().isBlank())
            throw new IllegalArgumentException("Title and description are required.");
        if(a.getStartTime()==null || a.getEndTime()==null || !a.getStartTime().isAfter(AppTime.now()) || !a.getEndTime().isAfter(a.getStartTime()))
            throw new IllegalArgumentException("Choose a future start and an end after the start.");
        if(Money.value(a.getStartingPrice()).signum()<=0)
            throw new IllegalArgumentException("Starting price must be positive.");
        if(a.getReservePrice()!=null && a.getReservePrice()<a.getStartingPrice())
            throw new IllegalArgumentException("Reserve must be at least the starting price, or leave it blank.");
        if(paymentMinutes<1 || offerMinutes<1)
            throw new IllegalStateException("Auction time windows are not configured correctly.");
        Money.fee(a.getStartingPrice(),commission);
        a.setBidIncrement(5);
        a.setExtensionThresholdMinutes(3);
        a.setExtensionDurationMinutes(3);
        a.setCommissionRate(commission);
        a.setOwner(user(owner));
        if(a.getSellerProfile()==null)
            a.setSellerProfile(sellerProfiles.ensureProfile(user(owner),SellerProfile.Type.INDIVIDUAL));
        sellerAccess.requireListingManager(user(owner),a.getSellerProfile().getId());
        a.setActive(true);
        AuctionItem saved=auctions.save(a);
        if(productId!=null) commitStock(saved,productId,branchId,owner);
        AfterCommit.run(()->messages.convertAndSend("/topic/auction-updated",saved.getId().toString()));return saved;
    }
    /** Takes one unit out of the shared stock for this auction. */
    private void commitStock(AuctionItem a,UUID productId,UUID branchId,String owner){
        com.mambesi.action.listing.ProductListing product=productListings.findByIdForUpdate(productId)
                .orElseThrow(()->new IllegalArgumentException("Product not found."));
        if(product.getSellerProfile()==null || !product.getSellerProfile().getId().equals(a.getSellerProfile().getId()))
            throw new IllegalArgumentException("You can only auction your own products.");
        stockService.commitForAuction(product,branchId,owner,a.getId(),"Set aside for auction: "+a.getTitle());
        a.setProductListingId(productId);
        a.setStockBranchId(branchId);
        a.setStockCommitted(true);
        auctions.save(a);
    }
    /** Gives the unit back when the auction ends without a sale. Safe to call more than once. */
    private void releaseStock(AuctionItem a,String reason){
        if(!a.isStockCommitted() || a.getProductListingId()==null) return;
        com.mambesi.action.listing.ProductListing product=productListings.findByIdForUpdate(a.getProductListingId()).orElse(null);
        if(product!=null)
            stockService.releaseFromAuction(product,a.getStockBranchId(),"system",a.getId(),reason+": "+a.getTitle());
        a.setStockCommitted(false);
    }
    public List<AuctionItem> getAllAuctions(int page,int size){
        return auctions.findForPage(page(page,size));
    }
    public List<AuctionItem> getOpenAuctions(int page,int size){
        return auctions.findOpenForPage(AppTime.now(),page(page,size));
    }
    public List<AuctionItem> getMyListings(String email,int page,int size){
        Set<UUID> profileIds=sellerAccess.profileIds(user(email));
        if(profileIds.isEmpty())return List.of();
        return auctions.findVisibleBySellerProfileIds(profileIds,page(page,size));
    }
    public List<AuctionItem> getMyWins(String email,int page,int size){
        return auctions.findByWinnerIdOrderByEndTimeDesc(user(email).getId(),page(page,size));
    }
    public List<AuctionItem> getAuctionsWonByUser(UUID id,int page,int size){
        return auctions.findByWinnerIdOrderByEndTimeDesc(id,page(page,size));
    }
    public List<AuctionItem> getMyLosses(String email,int page,int size){
        return auctions.findLostAuctionsByBidderId(user(email).getId(),page(page,size));
    }
    public List<AuctionItem> getMyActiveBids(String email,int page,int size){
        return auctions.findActiveBidsByBidderId(user(email).getId(),page(page,size));
    }
    public Double getMyHighestBid(UUID id,String email){
        var v=auctions.findHighestBidByUserAndAuction(id,user(email).getId());
        return v==null?null:v.doubleValue();
    }
    public AuctionItem getAuctionById(UUID id){
        return auctions.findById(id).orElseThrow(()->new IllegalArgumentException("Auction not found."));
    }
    @Transactional
    public AuctionItem closeExpiredAuction(UUID id){
        AuctionItem a=lock(id);
        return !a.isActive() || AppTime.now().isBefore(a.getEndTime())?a:closeLocked(a);
    }
    @Transactional
    public AuctionItem closeAuction(UUID id){return closeLocked(lock(id));}
    private AuctionItem closeLocked(AuctionItem a){
        if(!a.isActive()) return a;
        a.setActive(false);
        a.setWinner(null);
        a.setPaymentDeadline(null);
        Optional<Bid> top=bids.findFirstByAuctionItemIdOrderByAmountDescTimestampAsc(a.getId());
        if(top.isPresent() && meetsReserve(a,top.get().getAmount())){
            Bid b=top.get();
            a.setCurrentPrice(b.getAmount());
            a.setWinner(b.getBidder());
            Order o=orders.createOrderForAuctionWin(a,b.getBidder(),paymentMinutes);
            a.setPaymentDeadline(o.getPaymentDeadline());
            AfterCommit.run(()->email
                    .sendAuctionWonEmail(b.getBidder().getEmail(),a.getTitle(),b.getAmount(),paymentMinutes));
        }else{
            releaseStock(a,"Auction ended without a sale");
        }
        auctions.save(a);notifyChanged(a.getId(),"/topic/auction-closed");
        return a;
    }
    /** Changes an auction that has no bids yet. Once someone has bid, the terms are fixed. */
    @Transactional
    public AuctionItem updateAuction(UUID id,com.mambesi.action.auction.dto.AuctionRequest r,String owner){
        AuctionItem a=lock(id);requireOwner(a,owner);
        if(!a.isActive() || bids.existsByAuctionItemId(id) || orders.findByAuctionId(id).isPresent())
            throw new IllegalArgumentException("This auction can no longer be changed because it has a bid or has ended.");
        if(r.getTitle()==null || r.getTitle().isBlank() || r.getDescription()==null || r.getDescription().isBlank())
            throw new IllegalArgumentException("Title and description are required.");
        if(Money.value(r.getStartingPrice()).signum()<=0)
            throw new IllegalArgumentException("Starting price must be positive.");
        if(r.getReservePrice()>0 && r.getReservePrice()<r.getStartingPrice())
            throw new IllegalArgumentException("Reserve must be at least the starting price, or leave it blank.");
        var now=AppTime.now();
        boolean started=!now.isBefore(a.getStartTime());
        // A live auction keeps its start time. One that has not started may move its start to a future time.
        var start=started?a.getStartTime():r.getStartTime();
        if(!started && (start==null || !start.isAfter(now)))
            throw new IllegalArgumentException("Choose a future start time.");
        if(r.getEndTime()==null || !r.getEndTime().isAfter(start) || !r.getEndTime().isAfter(now))
            throw new IllegalArgumentException("Choose an end time in the future, after the start.");
        Money.fee(r.getStartingPrice(),commission);
        a.setTitle(r.getTitle().trim());
        a.setDescription(r.getDescription().trim());
        a.setStartingPrice(r.getStartingPrice());
        a.setCurrentPrice(r.getStartingPrice());
        a.setReservePrice(r.getReservePrice());
        a.setStartTime(start);
        a.setEndTime(r.getEndTime());
        a.setCategory(r.getCategory()==null||r.getCategory().isBlank()?null:r.getCategory().trim());
        // A missing image link keeps the current picture. A blank one removes it.
        if(r.getImageUrl()!=null) a.setImageUrl(r.getImageUrl().isBlank()?null:r.getImageUrl());
        AuctionItem saved=auctions.save(a);
        notifyChanged(id,"/topic/auction-updated");
        return saved;
    }
    @Transactional
    public void deleteAuction(UUID id,String owner){
        AuctionItem a=lock(id);requireOwner(a,owner);
        // An auction nobody paid for is hidden from the seller's list. Its history is kept.
        if(isUnpaid(a)){
            a.setArchived(true);
            auctions.save(a);notifyChanged(id,"/topic/auction-updated");
            return;
        }
        if(bids.existsByAuctionItemId(id) || orders.findByAuctionId(id).isPresent() || payments.findByAuctionItemId(id).isPresent() || deliveries.findByAuctionItemId(id).isPresent()) throw new IllegalArgumentException("This auction has transaction history and cannot be deleted. Keep it for your records.");
        releaseStock(a,"Auction deleted");
        auctions.delete(a);notifyChanged(id,"/topic/auction-updated");
    }
    /** Reopens for the usual 24 hours. */
    @Transactional
    public AuctionItem reopenAuction(UUID id,String owner){
        return reopenAuction(id,owner,24*60);
    }
    /**
     * An auction nobody paid for: it ended with a winner, every buyer who got a turn let it lapse,
     * and nothing is waiting or paid. The seller decides whether to reopen or remove it.
     */
    boolean isUnpaid(AuctionItem a){
        if(a.isActive() || a.getWinner()==null || !a.isOfferWorkflowFinished()) return false;
        if(offers.existsByAuctionIdAndStatus(a.getId(),RunnerUpOffer.Status.OFFERED)) return false;
        for(Order o:ordersForAuction(a.getId()))
            if(o.getStatus()!=OrderStatus.CANCELLED) return false;
        return !payments.existsByAuctionItemIdAndStatusIn(a.getId(),
                List.of(PaymentStatus.PENDING,PaymentStatus.HELD,PaymentStatus.REVIEW_REQUIRED,
                        PaymentStatus.REFUND_REQUESTED,PaymentStatus.RELEASE_REQUESTED,PaymentStatus.RELEASED))
                && deliveries.findByAuctionItemId(a.getId()).isEmpty();
    }
    /** Reopens a closed auction that has no buyer, for a period the seller chooses (1 hour to 30 days). */
    @Transactional
    public AuctionItem reopenAuction(UUID id,String owner,int durationMinutes){
        AuctionItem old=lock(id);requireOwner(old,owner);
        if(durationMinutes<60 || durationMinutes>30*24*60)
            throw new IllegalArgumentException("Choose a period between 1 hour and 30 days.");
        boolean unpaid=isUnpaid(old);
        if(old.isActive() || (old.getWinner()!=null && !unpaid))
            throw new IllegalArgumentException("Only a closed auction without a buyer can be relisted.");
        // New identity and empty bid history; the old auction remains untouched.
        AuctionItem a=new AuctionItem();
        a.setTitle(old.getTitle());
        a.setDescription(old.getDescription());
        a.setImageUrl(old.getImageUrl());
        a.setCategory(old.getCategory());
        a.setStartingPrice(old.getStartingPrice());
        a.setReservePrice(old.getReservePrice());
        a.setStartTime(AppTime.now().plusMinutes(1));
        a.setEndTime(AppTime.now().plusMinutes(1).plusMinutes(durationMinutes));
        a.setSellerProfile(old.getSellerProfile());
        // A relisted auction sets aside a fresh unit from the same product, if it still has one.
        AuctionItem fresh=createAuction(a,owner,old.getProductListingId(),old.getStockBranchId());
        // The old one is now replaced, so it leaves the seller's list and cannot be relisted twice.
        old.setArchived(true);
        auctions.save(old);
        return fresh;
    }
    /** Why an unpaid auction order was cancelled. The reassignment step recognises both. */
    public static final String PAYMENT_EXPIRED_REASON = "Payment deadline expired without a confirmed or unresolved payment";
    public static final String BUYER_CANCELLED_REASON = "Buyer cancelled before paying";

    @Transactional
    public void expirePaymentAndReassign(UUID id){
        AuctionItem a=lock(id);if(a.isActive() || a.isOfferWorkflowFinished()) return;
        for(RunnerUpOffer offer:offers.findByAuctionIdAndStatus(id,RunnerUpOffer.Status.OFFERED)){
            if(!AppTime.now().isBefore(offer.getExpiresAt())){offer.setStatus(RunnerUpOffer.Status.EXPIRED);
                offers.save(offer);}
        }
        Optional<Order> current=orders.findByAuctionId(id);
        if(current.isPresent() && current.get().getStatus()==OrderStatus.AWAITING_PAYMENT){
            Order o=current.get();
            if(o.getPaymentDeadline()==null || AppTime.now().isBefore(o.getPaymentDeadline()))
                return;
            // Pending attempts are uncertain. A callback or documented reconciliation must resolve them.
            if(payments.existsByOrderIdAndStatusIn(o.getId(),List.of(PaymentStatus.PENDING,PaymentStatus.HELD,
                    PaymentStatus.REVIEW_REQUIRED,PaymentStatus.REFUND_REQUESTED,PaymentStatus.RELEASE_REQUESTED,
                    PaymentStatus.RELEASED)))
                return;
            orders.transitionStatus(o.getId(),OrderStatus.CANCELLED,"system",PAYMENT_EXPIRED_REASON);
        }else if(current.isPresent() && (current.get().getStatus()!=OrderStatus.CANCELLED || !(PAYMENT_EXPIRED_REASON.equals(current.get().getLastReason()) || BUYER_CANCELLED_REASON.equals(current.get().getLastReason()))))
            return;
        if(current.isEmpty())
            return;
        if(offers.existsByAuctionIdAndStatus(id,RunnerUpOffer.Status.OFFERED))
            return;
        Set<UUID> committed=new HashSet<>();
        // Each prior buyer is retained in order history and never offered the same item again.
        for(Order o:ordersForAuction(id)) committed.add(o.getBuyer().getId());
        // After a few buyers have had their turn, stop waiting and let the seller decide.
        for(int offset=0;committed.size()<maxPaymentAttempts;offset++){
            List<Bid> candidates=bids.findByAuctionItemIdOrderByAmountDescTimestampAsc(id,PageRequest.of(offset,100));
            for(Bid b:candidates){
                UUID buyer=b.getBidder().getId();
                if(committed.contains(buyer) || offers.existsByAuctionIdAndBuyerId(id,buyer) || !meetsReserve(a,b.getAmount()) || b.getBidder().isBanned())
                    continue;

                RunnerUpOffer offer=offers.save(new RunnerUpOffer(a,b.getBidder(),b.getAmount(),offerMinutes));
                AfterCommit.run(()->email.sendEmail(b.getBidder().getEmail(),
                        "Optional offer: "+a.getTitle(),
                        "You may accept this item at R"+Money.value(b.getAmount())+" within "+offerMinutes+" minutes. Declining has no penalty. Open your ConnSB orders page."));
                notifyChanged(id,"/topic/auction-reassigned");
                return;
            }
            if(candidates.size()<100) break;
        }
        a.setOfferWorkflowFinished(true);
        releaseStock(a,"No buyer completed the purchase");
        auctions.save(a);
    }
    private List<Order> ordersForAuction(UUID id){
        return orderRepository().findByAuctionItemIdIn(List.of(id));
    }
    @Autowired
    private OrderRepository orderRepository;
    @Autowired
    private SellerProfileService sellerProfiles;
    @Autowired
    private SellerAccess sellerAccess;
    private OrderRepository orderRepository(){return orderRepository;}
    @Transactional public RunnerUpOffer respondToOffer(UUID offerId,String buyer,boolean accept){
        RunnerUpOffer reference=offers.findById(offerId)
                .orElseThrow(()->new IllegalArgumentException("Offer not found."));
        AuctionItem a=lock(reference.getAuction().getId());
        entityManager.refresh(reference);
        RunnerUpOffer offer=reference;
        if(!offer.getBuyer().getEmail().equals(buyer))
            throw new SecurityException("This offer belongs to another buyer.");
        if(offer.getStatus()!=RunnerUpOffer.Status.OFFERED || !AppTime.now().isBefore(offer.getExpiresAt()))
            throw new IllegalArgumentException("This offer is no longer available.");
        if(!accept){
            offer.setStatus(RunnerUpOffer.Status.DECLINED);
            offers.save(offer);
            notifyChanged(a.getId(),"/topic/auction-reassigned");
            return offer;
        }
        Optional<Order> current=orders.findByAuctionId(a.getId());
        if(current.isPresent() && current.get().getStatus()!=OrderStatus.CANCELLED)
            throw new IllegalStateException("The previous order is still unresolved.");
        if(payments.existsByAuctionItemIdAndStatusIn(a.getId(),
                List.of(PaymentStatus.PENDING,PaymentStatus.HELD,
                        PaymentStatus.REVIEW_REQUIRED,PaymentStatus.REFUND_REQUESTED,
                        PaymentStatus.RELEASE_REQUESTED,PaymentStatus.RELEASED)))
            throw new IllegalStateException("A payment needs reconciliation before this offer can be accepted.");
        if(a.isActive() || !meetsReserve(a,offer.getAmount()))
            throw new IllegalStateException("This offer cannot be accepted.");
        a.setWinner(offer.getBuyer());
        a.setCurrentPrice(offer.getAmount());
        Order o=orders.createOrderForAuctionWin(a,offer.getBuyer(),paymentMinutes);
        a.setPaymentDeadline(o.getPaymentDeadline());
        auctions.save(a);
        offer.setStatus(RunnerUpOffer.Status.ACCEPTED);
        offers.save(offer);
        notifyChanged(a.getId(),"/topic/auction-reassigned");
        return offer;
    }
    public List<RunnerUpOffer> getOffers(String email){
        return offers.findByBuyerEmailAndStatus(email,RunnerUpOffer.Status.OFFERED)
                .stream()
                .filter(o->AppTime.now().isBefore(o.getExpiresAt()))
                .toList();
    }
    private boolean meetsReserve(AuctionItem a,double amount){
        return a.getReservePrice()==null || a.getReservePrice()<=0 || Money.value(amount).compareTo(Money.value(a.getReservePrice()))>=0;
    }
    private AuctionItem lock(UUID id){
        return auctions.findByIdForUpdate(id)
                .orElseThrow(()->new IllegalArgumentException("Auction not found."));
    }
    private User user(String email){
        return users.findByEmail(email)
                .orElseThrow(()->new IllegalArgumentException("User not found."));
    }
    private void requireOwner(AuctionItem a,String email){
        User actor=user(email);
        if(a.getSellerProfile()!=null){
            sellerAccess.requireListingManager(actor,a.getSellerProfile().getId());
            return;
        }
        // Rows written before seller profiles existed fall back to the original owner check.
        if(!a.getOwner().getEmail().equals(email)) throw new SecurityException("Only the seller can do this.");
    }
    private PageRequest page(int number,int size){
        if(number<0 || size<1 || size>100)
            throw new IllegalArgumentException("Page must be non-negative and size between 1 and 100.");
        return PageRequest.of(number,size);
    }
    private void notifyChanged(UUID id,String topic){
        AfterCommit.run(()->messages.convertAndSend(topic,id.toString()));
    }
}
