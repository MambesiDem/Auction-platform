package com.mambesi.action.inventory;

import com.mambesi.action.common.AppTime;
import com.mambesi.action.listing.ProductListing;
import com.mambesi.action.listing.StockMovement;
import com.mambesi.action.listing.StockService;
import com.mambesi.action.location.StoreLocation;
import com.mambesi.action.location.StoreLocationRepository;
import com.mambesi.action.order.OrderStatus;
import com.mambesi.action.seller.SellerAccess;
import com.mambesi.action.storage.StorageArea;
import com.mambesi.action.user.User;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** The whole picture of a seller's stock, worked out in one place so every number agrees. */
@Service
public class InventoryService {

    public record ProductRow(UUID id, String title, String imageUrl, int stock, String status) {}
    public record BranchRow(UUID id, String name, boolean main, long products, long units) {}
    public record AuctionRow(UUID id, String title, LocalDateTime endTime, boolean hasWinner) {}
    public record LossRow(String title, int units, String note, LocalDateTime when) {}

    public record Overview(
            long productsTracked, long published, long drafts,
            long unitsAvailable,          // can be sold right now
            long unitsReservedOnline,     // taken by Buy Now orders still waiting for payment
            long unitsInAuctions,         // set aside for auctions that are live or not yet settled
            long unitsAwaitingHandover,   // paid for, still with the seller
            BigDecimal retailValue,       // available units at their selling price
            int lowThreshold, long lowStock, long outOfStock,
            List<ProductRow> attention,
            List<BranchRow> branches,
            List<AuctionRow> auctions,
            long damagedUnits30d, List<LossRow> losses,
            List<ProductRow> draftsWithStock,
            long unitsInStorage) {}      // kept in storage areas, not for sale until moved

    @PersistenceContext
    private EntityManager em;

    private final SellerAccess access;
    private final StockService stock;
    private final StoreLocationRepository locations;

    @Value("${stock.low-threshold:5}")
    private int lowThreshold;

    public InventoryService(SellerAccess access, StockService stock, StoreLocationRepository locations) {
        this.access = access;
        this.stock = stock;
        this.locations = locations;
    }

    private long count(String jpql, Set<UUID> ids, Object... extra) {
        var q = em.createQuery(jpql, Number.class).setParameter("ids", ids);
        for (int i = 0; i + 1 < extra.length; i += 2) q.setParameter((String) extra[i], extra[i + 1]);
        Number n = q.getSingleResult();
        return n == null ? 0 : n.longValue();
    }

    @Transactional(readOnly = true)
    public Overview overview(User user) {
        Set<UUID> ids = access.profileIds(user);
        if (ids.isEmpty()) {
            return new Overview(0, 0, 0, 0, 0, 0, 0, BigDecimal.ZERO, lowThreshold, 0, 0,
                    List.of(), List.of(), List.of(), 0, List.of(), List.of(), 0);
        }

        long published = count("select count(p) from ProductListing p where p.sellerProfile.id in :ids "
                + "and p.status = :s", ids, "s", ProductListing.Status.PUBLISHED);
        long drafts = count("select count(p) from ProductListing p where p.sellerProfile.id in :ids "
                + "and p.status = :s", ids, "s", ProductListing.Status.DRAFT);
        long units = count("select coalesce(sum(p.stockQuantity),0) from ProductListing p "
                + "where p.sellerProfile.id in :ids", ids);

        BigDecimal retail = em.createQuery("select coalesce(sum(p.stockQuantity * p.unitPrice),0) "
                        + "from ProductListing p where p.sellerProfile.id in :ids", BigDecimal.class)
                .setParameter("ids", ids).getSingleResult();

        long low = count("select count(p) from ProductListing p where p.sellerProfile.id in :ids "
                + "and p.status = :s and p.stockQuantity > 0 and p.stockQuantity <= :t",
                ids, "s", ProductListing.Status.PUBLISHED, "t", lowThreshold);
        long out = count("select count(p) from ProductListing p where p.sellerProfile.id in :ids "
                + "and p.status = :s and p.stockQuantity = 0", ids, "s", ProductListing.Status.PUBLISHED);

        long reserved = count("select coalesce(sum(coalesce(o.quantity,1)),0) from Order o "
                + "where o.sellerProfile.id in :ids and o.productListing is not null and o.status = :s",
                ids, "s", OrderStatus.AWAITING_PAYMENT);
        long handover = count("select coalesce(sum(coalesce(o.quantity,1)),0) from Order o "
                + "where o.sellerProfile.id in :ids and o.productListing is not null and o.status in :s",
                ids, "s", List.of(OrderStatus.PREPARATION, OrderStatus.COLLECTION_PENDING));

        List<AuctionRow> auctions = em.createQuery("select a from AuctionItem a "
                        + "where a.sellerProfile.id in :ids and a.stockCommitted = true "
                        + "order by a.endTime asc", com.mambesi.action.auction.AuctionItem.class)
                .setParameter("ids", ids).setMaxResults(50).getResultList().stream()
                .map(a -> new AuctionRow(a.getId(), a.getTitle(), a.getEndTime(), a.getWinner() != null))
                .toList();
        long inAuctions = count("select count(a) from AuctionItem a where a.sellerProfile.id in :ids "
                + "and a.stockCommitted = true", ids);

        List<ProductRow> attention = em.createQuery("select p from ProductListing p "
                        + "where p.sellerProfile.id in :ids and p.status = :s and p.stockQuantity <= :t "
                        + "order by p.stockQuantity asc, p.title asc", ProductListing.class)
                .setParameter("ids", ids).setParameter("s", ProductListing.Status.PUBLISHED)
                .setParameter("t", lowThreshold).setMaxResults(30).getResultList().stream()
                .map(p -> row(p)).toList();

        List<ProductRow> draftsWithStock = em.createQuery("select p from ProductListing p "
                        + "where p.sellerProfile.id in :ids and p.status = :s and p.stockQuantity > 0 "
                        + "order by p.title asc", ProductListing.class)
                .setParameter("ids", ids).setParameter("s", ProductListing.Status.DRAFT)
                .setMaxResults(30).getResultList().stream().map(p -> row(p)).toList();

        List<BranchRow> branches = new ArrayList<>();
        for (UUID profileId : ids) {
            var summary = stock.summaryByBranch(user, profileId);
            for (StoreLocation b : locations
                    .findBySellerProfileIdAndStatusOrderByDefaultLocationDescCreatedAtAsc(
                            profileId, StoreLocation.Status.ACTIVE)) {
                var s = summary.get(b.getId());
                branches.add(new BranchRow(b.getId(), b.getName(), b.isDefaultLocation(),
                        s == null ? 0 : s.products(), s == null ? 0 : s.units()));
            }
        }

        LocalDateTime since = AppTime.now().minusDays(30);
        List<StockMovement> lost = em.createQuery("select m from StockMovement m join fetch m.productListing l "
                        + "where l.sellerProfile.id in :ids and m.reason = :r and m.createdAt >= :since "
                        + "order by m.createdAt desc", StockMovement.class)
                .setParameter("ids", ids).setParameter("r", StockMovement.Reason.DAMAGED)
                .setParameter("since", since).setMaxResults(200).getResultList();
        long damaged = lost.stream().mapToLong(m -> Math.max(0, -m.getDelta())).sum();
        List<LossRow> losses = lost.stream().limit(10)
                .map(m -> new LossRow(m.getProductListing().getTitle(), Math.abs(m.getDelta()),
                        m.getNote(), m.getCreatedAt())).toList();

        long inStorage = count("select coalesce(sum(s.quantity),0) from ProductStorageStock s, StorageArea a "
                + "where s.storageAreaId = a.id and a.status = :st and a.sellerProfileId in :ids",
                ids, "st", StorageArea.Status.ACTIVE);

        return new Overview(published + drafts, published, drafts, units, reserved, inAuctions, handover,
                retail, lowThreshold, low, out, attention, branches, auctions, damaged, losses, draftsWithStock,
                inStorage);
    }

    private static ProductRow row(ProductListing p) {
        return new ProductRow(p.getId(), p.getTitle(), p.getImageUrl(), p.getStockQuantity(), p.getStatus().name());
    }
}
