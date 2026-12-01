package com.mambesi.action.order;
import com.mambesi.action.auction.AuctionItem;
import com.mambesi.action.listing.ProductListing;
import com.mambesi.action.user.User;
import com.mambesi.action.common.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import java.math.BigDecimal;
import com.mambesi.action.listing.StockMovement;
import com.mambesi.action.listing.StockService;


@Service
public class OrderService {

    private final OrderRepository orders;
    private final OrderEventRepository events;
    private final StockService stock;
    @Value("${platform.commission}")
    private double platformCommission;

    @Value("${buynow.reservation-minutes:10}")
    private int reservationMinutes;

    public OrderService(OrderRepository orders, OrderEventRepository events, StockService stock){
        this.orders=orders;
        this.events=events;
        this.stock=stock;
    }
    @Transactional
    public Order createOrderForAuctionWin(AuctionItem auction, User buyer,int minutes) {
        Optional<Order> existing=orders.findByAuctionItemId(auction.getId());
        if(existing.isPresent() && existing.get().getStatus()!=OrderStatus.CANCELLED) {
            if(!existing.get().getBuyer().getId().equals(buyer.getId()))
                throw new IllegalStateException("An unresolved order already exists. Contact support.");
            return existing.get();
        }
        Order o=new Order();
        o.setAuctionItem(auction);
        o.setBuyer(buyer);
        o.setSellerProfile(auction.getSellerProfile());
        o.setStatus(OrderStatus.AWAITING_PAYMENT);
        o.setAgreedPrice(auction.getCurrentPrice());

        if(auction.getCommissionRate()==null)
            throw new IllegalStateException("Auction fee policy must be reviewed before sale.");

        o.setCommissionRate(auction.getCommissionRate());
        o.setListingTitle(auction.getTitle());
        o.setListingDescription(auction.getDescription());
        o.setPaymentDeadline(AppTime.now().plusMinutes(minutes));
        o.setLastActorEmail("system");
        o.setLastReason("Buyer commitment created");
        orders.save(o);
        events.save(new OrderEvent(o,null,o.getStatus(),"system",o.getLastReason()));

        return o;
    }
    @Transactional
    public Order createOrderForBuyNow(ProductListing listing, User buyer,
                                      int quantity) {

        if (listing.getSeller() != null
                && listing.getSeller().getId().equals(buyer.getId())) {
            throw new IllegalArgumentException("You cannot buy your own listing.");
        }

        if (orders.existsByBuyerIdAndProductListingIdAndStatus(
                buyer.getId(), listing.getId(), OrderStatus.AWAITING_PAYMENT)) {
            throw new IllegalStateException(
                    "You already have an unpaid order for this item. "
                            + "Pay for it from My Orders, or wait for it to expire.");
        }

        if (listing.getStatus() != com.mambesi.action.listing.ProductListing.Status.PUBLISHED) {
            throw new IllegalStateException("Listing is not available for purchase.");
        }
        if (listing.getStockQuantity() < quantity) {
            throw new IllegalStateException("Insufficient stock.");
        }
        listing.setStockQuantity(listing.getStockQuantity() - quantity);
        java.math.BigDecimal unitPrice = listing.getUnitPrice();
        java.math.BigDecimal total = unitPrice.multiply(
                java.math.BigDecimal.valueOf(quantity));

        Order o = new Order();
        o.setProductListing(listing);
        o.setSeller(listing.getSeller());
        o.setSellerProfile(listing.getSellerProfile());
        o.setBuyer(buyer);
        o.setQuantity(quantity);
        o.setUnitPrice(unitPrice);
        o.setAgreedPrice(total.doubleValue());
        o.setCommissionRate(platformCommission);
        o.setListingTitle(listing.getTitle());
        o.setListingDescription(listing.getDescription());
        o.setPaymentDeadline(AppTime.now().plusMinutes(reservationMinutes));
        o.setLastActorEmail("system");
        o.setLastReason("Buy Now order created");
        orders.save(o);
        events.save(new OrderEvent(o, null, o.getStatus(), "system", o.getLastReason()));
        stock.record(listing, -quantity, StockMovement.Reason.ONLINE_SALE,
                "Reserved for a Buy Now order", buyer.getEmail(), o.getId());
        return o;
    }
    @Transactional
    public Order transitionStatus(UUID id,OrderStatus next,String actor,String reason){
        Order o=orders.findById(id).orElseThrow(()->new IllegalArgumentException("Order not found."));
        if(actor==null || actor.isBlank() || reason==null || reason.isBlank() || reason.length()>6000)
            throw new IllegalArgumentException("Actor and reason are required.");
        OrderStatus from=o.getStatus();
        if(from==next) return o; //Repeating the same already-applied event is harmless.
        boolean valid=switch(from){
            case AWAITING_PAYMENT -> next==OrderStatus.PREPARATION || next==OrderStatus.CANCELLED;
            case PREPARATION -> next==OrderStatus.COLLECTION_PENDING || next==OrderStatus.CANCELLED || next==OrderStatus.DISPUTED;
            case COLLECTION_PENDING -> next==OrderStatus.IN_TRANSIT || next==OrderStatus.CANCELLED || next==OrderStatus.DISPUTED;
            case IN_TRANSIT -> next==OrderStatus.DELIVERED || next==OrderStatus.RETURNING || next==OrderStatus.DISPUTED;
            case DELIVERED, COMPLETED -> next==OrderStatus.COMPLETED || next==OrderStatus.DISPUTED;
            case DISPUTED -> Set.of(OrderStatus.PREPARATION,OrderStatus.COLLECTION_PENDING,OrderStatus.IN_TRANSIT,
                    OrderStatus.DELIVERED, OrderStatus.COMPLETED,OrderStatus.RETURNING,OrderStatus.CANCELLED).contains(next);
            case RETURNING -> next==OrderStatus.COMPLETED || next==OrderStatus.CANCELLED || next==OrderStatus.DISPUTED;
            default -> false;
        };
        if(!valid) throw new IllegalStateException("Invalid order transition: "+from+" to "+next);
        o.setStatus(next);
        o.setLastActorEmail(actor);
        o.setLastReason(reason);
        orders.save(o);
        events.save(new OrderEvent(o,from,next,actor,reason));

        return o;
    }
    public Optional<Order> findByAuctionId(UUID id){return orders.findByAuctionItemId(id);}
    public Order getByAuctionId(UUID id){
        return findByAuctionId(id).orElseThrow(()->new IllegalArgumentException("Order not found."));
    }
    public Optional<Order> findById(UUID id) {
        return orders.findById(id);
    }
    public List<Order> getOrdersForBuyer(UUID id){return orders.findByBuyerId(id);}
    public List<Order> getOrdersForSeller(String email){return orders.findByAuctionItemOwnerEmail(email);}
}
