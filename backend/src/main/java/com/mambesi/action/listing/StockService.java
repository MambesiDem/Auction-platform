package com.mambesi.action.listing;

import com.mambesi.action.seller.SellerAccess;
import com.mambesi.action.user.User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;
import java.util.UUID;

/** The only place that writes the stock history. */
@Service
public class StockService {

    private static final Set<String> MANAGER_ROLES =
            Set.of("OWNER", "ADMINISTRATOR", "STORE_MANAGER");

    private static final Set<StockMovement.Reason> MANUAL_REASONS = Set.of(
            StockMovement.Reason.RESTOCK,
            StockMovement.Reason.SOLD_IN_STORE,
            StockMovement.Reason.DAMAGED,
            StockMovement.Reason.CORRECTION);

    private final ProductListingRepository listings;
    private final StockMovementRepository movements;
    private final SellerAccess access;

    public StockService(ProductListingRepository listings,
                        StockMovementRepository movements,
                        SellerAccess access) {
        this.listings = listings;
        this.movements = movements;
        this.access = access;
    }

    /**
     * Logs a change that has ALREADY been applied to a listing the caller holds locked.
     * Used by the reservation, expiry and create paths.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void record(ProductListing listing, int delta, StockMovement.Reason reason,
                       String note, String actorEmail, UUID orderId) {
        movements.save(new StockMovement(listing, delta, listing.getStockQuantity(),
                reason, note, actorEmail, orderId));
    }

    /** Change stock by an amount (plus or minus) for an in-store reason. */
    @Transactional
    public ProductListing adjust(User user, UUID listingId, int amount,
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

        return apply(listing, amount, reason, note, user.getEmail());
    }

    /** Set the exact count after counting shelves. Managers only. */
    @Transactional
    public ProductListing stocktake(User user, UUID listingId, int quantity, String rawNote) {
        String note = clean(rawNote);
        if (note == null) {
            throw new IllegalArgumentException("Add a note for the stocktake.");
        }

        ProductListing listing = lock(listingId);
        String role = roleOf(user, listing);
        if (role == null || !MANAGER_ROLES.contains(role)) {
            throw new SecurityException("You do not have permission to change this stock.");
        }

        int delta = quantity - listing.getStockQuantity();
        if (delta == 0) {
            throw new IllegalArgumentException("The count matches the current stock.");
        }
        return apply(listing, delta, StockMovement.Reason.STOCKTAKE, note, user.getEmail());
    }

    private ProductListing apply(ProductListing listing, int delta,
                                 StockMovement.Reason reason, String note, String actor) {
        long next = (long) listing.getStockQuantity() + delta;
        if (next < 0) {
            throw new IllegalArgumentException(
                    "Stock cannot go below zero. There are only "
                            + listing.getStockQuantity() + " in stock.");
        }
        if (next > 10_000_000L) {
            throw new IllegalArgumentException("That quantity is too large.");
        }
        listing.setStockQuantity((int) next);
        listings.save(listing);
        record(listing, delta, reason, note, actor, null);
        return listing;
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