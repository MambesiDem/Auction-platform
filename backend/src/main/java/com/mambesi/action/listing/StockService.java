package com.mambesi.action.listing;

import com.mambesi.action.location.StoreLocation;
import com.mambesi.action.location.StoreLocationRepository;
import com.mambesi.action.seller.SellerAccess;
import com.mambesi.action.user.User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

/** The only place that changes branch stock and writes the stock history. */
@Service
public class StockService {

    private static final Set<String> MANAGER_ROLES =
            Set.of("OWNER", "ADMINISTRATOR", "STORE_MANAGER");

    private static final Set<StockMovement.Reason> MANUAL_REASONS = Set.of(
            StockMovement.Reason.RESTOCK,
            StockMovement.Reason.SOLD_IN_STORE,
            StockMovement.Reason.DAMAGED,
            StockMovement.Reason.CORRECTION);

    private static final long MAX_TOTAL = 10_000_000L;

    public record BucketView(UUID branchId, String branchName, boolean main, int quantity) {}

    public record BranchSummary(long products, long units) {}

    private final ProductListingRepository listings;
    private final StockMovementRepository movements;
    private final ProductBranchStockRepository branchStock;
    private final StoreLocationRepository locations;
    private final SellerAccess access;

    public StockService(ProductListingRepository listings,
                        StockMovementRepository movements,
                        ProductBranchStockRepository branchStock,
                        StoreLocationRepository locations,
                        SellerAccess access) {
        this.listings = listings;
        this.movements = movements;
        this.branchStock = branchStock;
        this.locations = locations;
        this.access = access;
    }

    // ------------------------------------------------------------------
    // Automatic entries. The caller already holds the listing row locked.
    // ------------------------------------------------------------------

    /** A new listing's starting stock goes into the main branch, if there is one. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void recordInitial(ProductListing listing, String actor) {
        int quantity = listing.getStockQuantity();
        // A product can be saved with no stock yet. A zero entry is not a movement.
        if (quantity == 0) return;
        Optional<StoreLocation> main = mainBranch(profileId(listing));

        if (main.isPresent()) {
            ProductBranchStock row = row(listing, main.get().getId());
            row.setQuantity(quantity);
            branchStock.save(row);
            movements.save(new StockMovement(listing, main.get().getId(), quantity, quantity,
                    StockMovement.Reason.INITIAL, "Listing created", actor, null));
        } else {
            movements.save(new StockMovement(listing, null, quantity, quantity,
                    StockMovement.Reason.INITIAL, "Listing created", actor, null));
        }
    }

    /**
     * An online reservation. The listing total is already reduced. Units come from the
     * main branch first, then the other branches, then unassigned stock.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void recordOnlineSale(ProductListing listing, int quantity, String actor, UUID orderId) {
        UUID mainId = mainBranch(profileId(listing)).map(StoreLocation::getId).orElse(null);

        List<ProductBranchStock> rows = new ArrayList<>(branchStock.findByProductListingId(listing.getId()));
        rows.sort(Comparator
                .comparing((ProductBranchStock r) -> !r.getBranchId().equals(mainId))
                .thenComparing(r -> -r.getQuantity()));

        int remaining = quantity;
        for (ProductBranchStock row : rows) {
            if (remaining == 0) break;
            int take = Math.min(row.getQuantity(), remaining);
            if (take <= 0) continue;

            row.setQuantity(row.getQuantity() - take);
            branchStock.save(row);
            remaining -= take;

            movements.save(new StockMovement(listing, row.getBranchId(), -take, row.getQuantity(),
                    StockMovement.Reason.ONLINE_SALE, "Reserved for a Buy Now order", actor, orderId));
        }

        if (remaining > 0) {
            int unassignedAfter = listing.getStockQuantity() - sumRows(listing.getId());
            if (unassignedAfter < 0) {
                throw new IllegalStateException("Branch stock does not match the listing stock.");
            }
            movements.save(new StockMovement(listing, null, -remaining, unassignedAfter,
                    StockMovement.Reason.ONLINE_SALE, "Reserved for a Buy Now order", actor, orderId));
        }
    }

    /** An unpaid reservation expired. The listing total is already restored. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void releaseReservation(ProductListing listing, UUID orderId, int quantity) {
        UUID mainId = mainBranch(profileId(listing)).map(StoreLocation::getId).orElse(null);

        // Where did the units come from? Orders from before branch stock have no record.
        // A cart order has sales for several listings. Only this listing's units come back here.
        List<StockMovement> sales = movements
                .findByOrderIdAndReason(orderId, StockMovement.Reason.ONLINE_SALE).stream()
                .filter(m -> m.getProductListing().getId().equals(listing.getId()))
                .toList();

        Map<UUID, Integer> restore = new LinkedHashMap<>();
        int toUnassigned = 0;

        if (sales.isEmpty()) {
            if (mainId != null) restore.put(mainId, quantity);
            else toUnassigned = quantity;
        } else {
            for (StockMovement sale : sales) {
                int units = -sale.getDelta();
                if (units <= 0) continue;

                UUID target = sale.getBranchId();
                if (target != null && !isActive(target)) {
                    target = mainId;
                }
                if (target == null) toUnassigned += units;
                else restore.merge(target, units, Integer::sum);
            }
        }

        for (Map.Entry<UUID, Integer> entry : restore.entrySet()) {
            ProductBranchStock row = row(listing, entry.getKey());
            row.setQuantity(row.getQuantity() + entry.getValue());
            branchStock.save(row);
            movements.save(new StockMovement(listing, entry.getKey(), entry.getValue(),
                    row.getQuantity(), StockMovement.Reason.RESERVATION_RELEASED,
                    "Payment window expired", "system", orderId));
        }

        if (toUnassigned > 0) {
            int unassignedAfter = listing.getStockQuantity() - sumRows(listing.getId());
            movements.save(new StockMovement(listing, null, toUnassigned, unassignedAfter,
                    StockMovement.Reason.RESERVATION_RELEASED,
                    "Payment window expired", "system", orderId));
        }
    }

    /**
     * Units sold at the counter. They come out of the same stock that online buyers use.
     * The caller already holds the listing row locked.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void recordInPersonSale(ProductListing listing, UUID branchId, int quantity,
                                   String actor, UUID saleId, String note) {
        if (quantity <= 0) {
            throw new IllegalArgumentException("Enter a quantity of at least one.");
        }
        checkBucket(listing, branchId);
        apply(listing, branchId, -quantity, StockMovement.Reason.SOLD_IN_STORE, note, actor, saleId, null);
    }

    /**
     * A voided sale puts its units back. If the branch has since been archived, the units
     * go to the main branch instead. The caller already holds the listing row locked.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void restoreFromVoidedSale(ProductListing listing, UUID branchId, int quantity,
                                      String actor, UUID saleId, String note) {
        UUID target = branchId;
        if (target != null && !isActive(target)) {
            target = mainBranch(profileId(listing)).map(StoreLocation::getId).orElse(null);
        }
        apply(listing, target, quantity, StockMovement.Reason.CORRECTION, note, actor, saleId, null);
    }

    /**
     * Units received from a supplier or another source. They join the same stock that
     * online buyers and counter sales use. The caller already holds the listing row locked.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void recordReceipt(ProductListing listing, UUID branchId, int quantity,
                              String actor, UUID receiptId, String note) {
        if (quantity <= 0) {
            throw new IllegalArgumentException("Enter a quantity of at least one.");
        }
        checkBucket(listing, branchId);
        apply(listing, branchId, quantity, StockMovement.Reason.RESTOCK, note, actor, null, receiptId);
    }

    /**
     * One unit is set aside for an auction. It leaves the stock that online and counter
     * sales draw on. The caller already holds the listing row locked.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void commitForAuction(ProductListing listing, UUID branchId, String actor,
                                 UUID auctionId, String note) {
        checkBucket(listing, branchId);
        if (listing.getStockQuantity() < 1) {
            throw new IllegalArgumentException("None of this product is available to auction.");
        }
        apply(listing, branchId, -1, StockMovement.Reason.AUCTION_COMMIT, note, actor,
                null, null, auctionId);
    }

    /**
     * The auction ended without a sale, so its unit goes back into stock. If the branch has
     * been archived since, the unit goes to the main branch. The caller holds the row locked.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void releaseFromAuction(ProductListing listing, UUID branchId, String actor,
                                   UUID auctionId, String note) {
        UUID target = branchId;
        if (target != null && !isActive(target)) {
            target = mainBranch(profileId(listing)).map(StoreLocation::getId).orElse(null);
        }
        apply(listing, target, 1, StockMovement.Reason.AUCTION_RELEASED, note, actor,
                null, null, auctionId);
    }

    /**
     * Units leave a storage area and join the sellable stock. The total does not change.
     * The caller already holds the listing row locked.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void addFromStorage(ProductListing listing, UUID branchId, int quantity,
                               String actor, String note) {
        if (quantity <= 0) {
            throw new IllegalArgumentException("Enter a quantity of at least one.");
        }
        checkBucket(listing, branchId);
        apply(listing, branchId, quantity, StockMovement.Reason.MOVED_TO_SELLABLE, note, actor, null, null);
    }

    /**
     * Sellable units are put away into a storage area. They stop being available to buyers.
     * The caller already holds the listing row locked.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void removeToStorage(ProductListing listing, UUID branchId, int quantity,
                                String actor, String note) {
        if (quantity <= 0) {
            throw new IllegalArgumentException("Enter a quantity of at least one.");
        }
        checkBucket(listing, branchId);
        apply(listing, branchId, -quantity, StockMovement.Reason.MOVED_TO_STORAGE, note, actor, null, null);
    }

    /** A receipt was entered by mistake. Its units come back out, if they are still in stock. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void reverseReceipt(ProductListing listing, UUID branchId, int quantity,
                               String actor, UUID receiptId, String note) {
        apply(listing, branchId, -quantity, StockMovement.Reason.CORRECTION, note, actor, null, receiptId);
    }

    // ------------------------------------------------------------------
    // Changes made by people
    // ------------------------------------------------------------------

    /** Change one branch's stock by an amount (plus or minus) for an in-store reason. */
    @Transactional
    public ProductListing adjust(User user, UUID listingId, UUID branchId, int amount,
                                 StockMovement.Reason reason, String rawNote) {
        if (amount == 0) {
            throw new IllegalArgumentException("Enter an amount other than zero.");
        }
        if (!MANUAL_REASONS.contains(reason)) {
            throw new IllegalArgumentException("That reason cannot be chosen by hand.");
        }
        if ((reason == StockMovement.Reason.RESTOCK && amount < 0)
                || ((reason == StockMovement.Reason.SOLD_IN_STORE
                || reason == StockMovement.Reason.DAMAGED) && amount > 0)) {
            throw new IllegalArgumentException(
                    reason == StockMovement.Reason.RESTOCK
                            ? "A restock must add units."
                            : "This reason must remove units.");
        }
        String note = clean(rawNote);
        if (reason == StockMovement.Reason.CORRECTION && note == null) {
            throw new IllegalArgumentException("Add a short note explaining the correction.");
        }

        ProductListing listing = lock(listingId);
        String role = roleOf(user, listing);

        boolean manager = role != null && MANAGER_ROLES.contains(role);
        boolean salesInStore = "SALES".equals(role)
                && reason == StockMovement.Reason.SOLD_IN_STORE;
        if (!manager && !salesInStore) {
            throw new SecurityException("You do not have permission to change this stock.");
        }

        checkBucket(listing, branchId);
        return apply(listing, branchId, amount, reason, note, user.getEmail(), null, null);
    }

    /** Set one branch's exact count after counting shelves. Managers only. */
    @Transactional
    public ProductListing stocktake(User user, UUID listingId, UUID branchId,
                                    int quantity, String rawNote) {
        String note = clean(rawNote);
        if (note == null) {
            throw new IllegalArgumentException("Add a note for the stocktake.");
        }

        ProductListing listing = lock(listingId);
        String role = roleOf(user, listing);
        if (role == null || !MANAGER_ROLES.contains(role)) {
            throw new SecurityException("You do not have permission to change this stock.");
        }

        checkBucket(listing, branchId);

        int delta = quantity - bucketQuantity(listing, branchId);
        if (delta == 0) {
            throw new IllegalArgumentException("The count matches the current stock.");
        }
        return apply(listing, branchId, delta, StockMovement.Reason.STOCKTAKE, note, user.getEmail(), null, null);
    }

    // ------------------------------------------------------------------
    // Branch events (called from StoreLocationService)
    // ------------------------------------------------------------------

    /** The first branch has just been created. Unassigned stock moves into it. */
    @Transactional
    public void assignUnassignedToMain(UUID profileId, UUID mainBranchId, String actor) {
        for (UUID id : listings.findIdsBySellerProfileId(profileId)) {
            ProductListing listing = listings.findByIdForUpdate(id).orElse(null);
            if (listing == null) continue;

            int unassigned = listing.getStockQuantity() - sumRows(id);
            if (unassigned <= 0) continue;

            ProductBranchStock row = row(listing, mainBranchId);
            row.setQuantity(row.getQuantity() + unassigned);
            branchStock.save(row);
            movements.save(new StockMovement(listing, mainBranchId, unassigned, row.getQuantity(),
                    StockMovement.Reason.TRANSFER_IN, "Stock moved into your main branch", actor, null));
        }
    }

    /** A branch was archived. Its stock moves to the main branch, or becomes unassigned. */
    @Transactional
    public void moveStockOnArchive(UUID profileId, UUID archivedId, UUID newMainId, String actor) {
        for (ProductBranchStock found
                : branchStock.findByBranchIdAndQuantityGreaterThan(archivedId, 0)) {
            ProductListing listing = listings
                    .findByIdForUpdate(found.getProductListing().getId()).orElse(null);
            if (listing == null) continue;

            ProductBranchStock row = branchStock
                    .findByProductListingIdAndBranchId(listing.getId(), archivedId).orElse(null);
            if (row == null || row.getQuantity() <= 0) continue;

            int units = row.getQuantity();
            row.setQuantity(0);
            branchStock.save(row);
            movements.save(new StockMovement(listing, archivedId, -units, 0,
                    StockMovement.Reason.TRANSFER_OUT, "Branch archived", actor, null));

            if (newMainId != null) {
                ProductBranchStock main = row(listing, newMainId);
                main.setQuantity(main.getQuantity() + units);
                branchStock.save(main);
                movements.save(new StockMovement(listing, newMainId, units, main.getQuantity(),
                        StockMovement.Reason.TRANSFER_IN, "Moved from an archived branch", actor, null));
            }
        }
    }

    // ------------------------------------------------------------------
    // Reading
    // ------------------------------------------------------------------

    /** Units per branch for each listing, main branch first. Unassigned stock shows last. */
    @Transactional(readOnly = true)
    public Map<UUID, List<BucketView>> breakdown(Collection<ProductListing> items) {
        Map<UUID, List<BucketView>> result = new HashMap<>();
        if (items.isEmpty()) return result;

        List<UUID> ids = items.stream().map(ProductListing::getId).toList();

        Map<UUID, List<ProductBranchStock>> rowsByListing = branchStock.findByProductListingIdIn(ids)
                .stream()
                .collect(Collectors.groupingBy(r -> r.getProductListing().getId()));

        Set<UUID> branchIds = rowsByListing.values().stream()
                .flatMap(List::stream)
                .map(ProductBranchStock::getBranchId)
                .collect(Collectors.toSet());

        Map<UUID, StoreLocation> branches = locations.findAllById(branchIds).stream()
                .collect(Collectors.toMap(StoreLocation::getId, b -> b));

        for (ProductListing listing : items) {
            List<ProductBranchStock> rows = rowsByListing.getOrDefault(listing.getId(), List.of());
            List<BucketView> buckets = new ArrayList<>();
            int sum = 0;

            for (ProductBranchStock row : rows) {
                sum += row.getQuantity();
                StoreLocation branch = branches.get(row.getBranchId());
                if (row.getQuantity() > 0 && branch != null) {
                    buckets.add(new BucketView(branch.getId(), branch.getName(),
                            branch.isDefaultLocation(), row.getQuantity()));
                }
            }

            buckets.sort(Comparator
                    .comparing((BucketView b) -> !b.main())
                    .thenComparing(b -> -b.quantity()));

            int unassigned = listing.getStockQuantity() - sum;
            if (unassigned > 0) {
                buckets.add(new BucketView(null, "Not in a branch", false, unassigned));
            }
            result.put(listing.getId(), buckets);
        }
        return result;
    }

    /** Products and units per branch, for the Branches page. */
    @Transactional(readOnly = true)
    public Map<UUID, BranchSummary> summaryByBranch(User user, UUID profileId) {
        if (!access.isMember(user, profileId)) {
            throw new SecurityException("You do not have access to this seller profile.");
        }

        Map<UUID, BranchSummary> result = new HashMap<>();
        for (Object[] r : branchStock.summarize(profileId)) {
            result.put((UUID) r[0],
                    new BranchSummary(((Number) r[1]).longValue(), ((Number) r[2]).longValue()));
        }
        return result;
    }

    // ------------------------------------------------------------------
    // Internals
    // ------------------------------------------------------------------

    private ProductListing apply(ProductListing listing, UUID branchId, int delta,
                                 StockMovement.Reason reason, String note, String actor,
                                 UUID saleId, UUID receiptId) {
        return apply(listing, branchId, delta, reason, note, actor, saleId, receiptId, null);
    }

    private ProductListing apply(ProductListing listing, UUID branchId, int delta,
                                 StockMovement.Reason reason, String note, String actor,
                                 UUID saleId, UUID receiptId, UUID auctionId) {
        long nextTotal = (long) listing.getStockQuantity() + delta;
        if (nextTotal < 0) {
            throw new IllegalArgumentException("Stock cannot go below zero.");
        }
        if (nextTotal > MAX_TOTAL) {
            throw new IllegalArgumentException("That quantity is too large.");
        }

        int bucketAfter;
        if (branchId != null) {
            ProductBranchStock row = row(listing, branchId);
            long nextRow = (long) row.getQuantity() + delta;
            if (nextRow < 0) {
                throw new IllegalArgumentException(
                        "Stock cannot go below zero. There are only "
                                + row.getQuantity() + " at this branch.");
            }
            row.setQuantity((int) nextRow);
            branchStock.save(row);
            bucketAfter = (int) nextRow;
        } else {
            int before = listing.getStockQuantity() - sumRows(listing.getId());
            long next = (long) before + delta;
            if (next < 0) {
                throw new IllegalArgumentException(
                        "Stock cannot go below zero. There are only " + before + " in stock.");
            }
            bucketAfter = (int) next;
        }

        listing.setStockQuantity((int) nextTotal);
        listings.save(listing);
        movements.save(new StockMovement(listing, branchId, delta, bucketAfter,
                reason, note, actor, null, saleId, receiptId, auctionId));
        return listing;
    }

    /** A branch is required when the business has branches. It must belong to this seller. */
    private void checkBucket(ProductListing listing, UUID branchId) {
        UUID profileId = profileId(listing);

        if (branchId != null) {
            if (profileId == null) {
                throw new IllegalArgumentException("This product has no branches.");
            }
            StoreLocation branch = locations.findByIdAndSellerProfileId(branchId, profileId)
                    .orElseThrow(() -> new IllegalArgumentException("Branch not found."));
            if (branch.getStatus() != StoreLocation.Status.ACTIVE) {
                throw new IllegalArgumentException("This branch is archived.");
            }
        } else if (profileId != null
                && locations.countBySellerProfileIdAndStatus(profileId, StoreLocation.Status.ACTIVE) > 0) {
            throw new IllegalArgumentException("Choose which branch this stock is in.");
        }
    }

    private int bucketQuantity(ProductListing listing, UUID branchId) {
        if (branchId == null) {
            return listing.getStockQuantity() - sumRows(listing.getId());
        }
        return branchStock.findByProductListingIdAndBranchId(listing.getId(), branchId)
                .map(ProductBranchStock::getQuantity)
                .orElse(0);
    }

    private ProductBranchStock row(ProductListing listing, UUID branchId) {
        return branchStock.findByProductListingIdAndBranchId(listing.getId(), branchId)
                .orElseGet(() -> new ProductBranchStock(listing, branchId));
    }

    private int sumRows(UUID listingId) {
        return branchStock.findByProductListingId(listingId).stream()
                .mapToInt(ProductBranchStock::getQuantity)
                .sum();
    }

    private boolean isActive(UUID branchId) {
        return locations.findById(branchId)
                .map(b -> b.getStatus() == StoreLocation.Status.ACTIVE)
                .orElse(false);
    }

    private Optional<StoreLocation> mainBranch(UUID profileId) {
        if (profileId == null) return Optional.empty();
        return locations
                .findBySellerProfileIdAndStatusOrderByDefaultLocationDescCreatedAtAsc(
                        profileId, StoreLocation.Status.ACTIVE)
                .stream()
                .findFirst();
    }

    private UUID profileId(ProductListing listing) {
        return listing.getSellerProfile() == null ? null : listing.getSellerProfile().getId();
    }

    private ProductListing lock(UUID id) {
        return listings.findByIdForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Listing not found."));
    }

    private String roleOf(User user, ProductListing listing) {
        if (listing.getSellerProfile() != null) {
            return access.membership(user, listing.getSellerProfile().getId())
                    .map(m -> m.getRole().name())
                    .orElse(null);
        }
        return listing.getSeller().getId().equals(user.getId()) ? "OWNER" : null;
    }

    private String clean(String raw) {
        if (raw == null) return null;
        String t = raw.trim();
        return t.isEmpty() ? null : t;
    }
}