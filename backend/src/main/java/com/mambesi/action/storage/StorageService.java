package com.mambesi.action.storage;

import com.mambesi.action.listing.ProductListing;
import com.mambesi.action.listing.ProductListingRepository;
import com.mambesi.action.listing.StockMovement;
import com.mambesi.action.listing.StockMovementRepository;
import com.mambesi.action.listing.StockService;
import com.mambesi.action.location.StoreLocation;
import com.mambesi.action.location.StoreLocationRepository;
import com.mambesi.action.seller.SellerAccess;
import com.mambesi.action.user.User;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

/**
 * Stock that is kept but not for sale yet. A branch has storage areas such as a back room.
 * Units in an area cannot be bought, bid on or sold at the counter. They are moved into the
 * sellable stock first, and the sellable stock is what every sale draws on.
 * Sellable units are changed through {@link StockService}, the one place that does that.
 */
@Service
public class StorageService {

    private static final int MAX_AREAS_PER_BRANCH = 20;
    private static final int MAX_QUANTITY = 1_000_000;

    public record AreaView(UUID id, UUID branchId, String branchName, String name, long units, long products) {}

    public record AreaLine(UUID areaId, String areaName, int quantity) {}

    public record ProductView(UUID id, String title, String imageUrl, String status,
                              int sellable, int stored, int total, List<AreaLine> areas) {}

    public record Overview(long sellableUnits, long storedUnits, long totalUnits,
                           List<AreaView> areas, List<ProductView> products) {}

    @PersistenceContext
    private EntityManager em;

    private final StorageAreaRepository areas;
    private final ProductStorageStockRepository stored;
    private final ProductListingRepository listings;
    private final StockMovementRepository movements;
    private final StoreLocationRepository locations;
    private final StockService stock;
    private final SellerAccess access;

    public StorageService(StorageAreaRepository areas, ProductStorageStockRepository stored,
                          ProductListingRepository listings, StockMovementRepository movements,
                          StoreLocationRepository locations, StockService stock, SellerAccess access) {
        this.areas = areas;
        this.stored = stored;
        this.listings = listings;
        this.movements = movements;
        this.locations = locations;
        this.stock = stock;
        this.access = access;
    }

    // ------------------------------------------------------------------
    // Reading
    // ------------------------------------------------------------------

    @Transactional(readOnly = true)
    public Overview overview(User user) {
        Set<UUID> profileIds = access.profileIds(user);
        if (profileIds.isEmpty()) {
            return new Overview(0, 0, 0, List.of(), List.of());
        }

        Map<UUID, StoreLocation> activeBranches = new HashMap<>();
        for (UUID profileId : profileIds) {
            locations.findBySellerProfileIdAndStatusOrderByDefaultLocationDescCreatedAtAsc(
                            profileId, StoreLocation.Status.ACTIVE)
                    .forEach(b -> activeBranches.put(b.getId(), b));
        }

        List<StorageArea> activeAreas = areas
                .findBySellerProfileIdInAndStatusOrderByCreatedAtAsc(profileIds, StorageArea.Status.ACTIVE)
                .stream()
                .filter(a -> activeBranches.containsKey(a.getBranchId()))
                .toList();
        Map<UUID, StorageArea> areaById = activeAreas.stream()
                .collect(Collectors.toMap(StorageArea::getId, a -> a));

        List<ProductStorageStock> rows = activeAreas.isEmpty()
                ? List.of()
                : stored.findFilled(areaById.keySet());

        Map<UUID, long[]> perArea = new HashMap<>();   // units, products
        Map<UUID, List<ProductStorageStock>> perProduct = new LinkedHashMap<>();
        for (ProductStorageStock row : rows) {
            long[] totals = perArea.computeIfAbsent(row.getStorageAreaId(), k -> new long[2]);
            totals[0] += row.getQuantity();
            totals[1] += 1;
            perProduct.computeIfAbsent(row.getProductListing().getId(), k -> new ArrayList<>()).add(row);
        }

        List<AreaView> areaViews = activeAreas.stream()
                .map(a -> {
                    long[] t = perArea.getOrDefault(a.getId(), new long[2]);
                    return new AreaView(a.getId(), a.getBranchId(),
                            activeBranches.get(a.getBranchId()).getName(), a.getName(), t[0], t[1]);
                })
                .toList();

        List<ProductView> productViews = perProduct.values().stream()
                .map(list -> {
                    ProductListing p = list.get(0).getProductListing();
                    int storedUnits = list.stream().mapToInt(ProductStorageStock::getQuantity).sum();
                    List<AreaLine> lines = list.stream()
                            .map(r -> new AreaLine(r.getStorageAreaId(),
                                    areaById.get(r.getStorageAreaId()).getName(), r.getQuantity()))
                            .toList();
                    return new ProductView(p.getId(), p.getTitle(), p.getImageUrl(), p.getStatus().name(),
                            p.getStockQuantity(), storedUnits, p.getStockQuantity() + storedUnits, lines);
                })
                .sorted(Comparator.comparing(ProductView::title, String.CASE_INSENSITIVE_ORDER))
                .toList();

        long sellable = em.createQuery("select coalesce(sum(p.stockQuantity), 0) from ProductListing p "
                        + "where p.sellerProfile.id in :ids", Number.class)
                .setParameter("ids", profileIds).getSingleResult().longValue();
        long storedTotal = areaViews.stream().mapToLong(AreaView::units).sum();

        return new Overview(sellable, storedTotal, sellable + storedTotal, areaViews, productViews);
    }

    // ------------------------------------------------------------------
    // Areas
    // ------------------------------------------------------------------

    @Transactional
    public Overview createArea(User user, UUID branchId, String rawName) {
        UUID profileId = profileOfBranch(user, branchId);
        access.requireListingManager(user, profileId);

        String name = cleanName(rawName);
        List<StorageArea> existing = areas.findByBranchIdAndStatusOrderByCreatedAtAsc(
                branchId, StorageArea.Status.ACTIVE);
        if (existing.size() >= MAX_AREAS_PER_BRANCH) {
            throw new IllegalArgumentException("A branch can have at most " + MAX_AREAS_PER_BRANCH + " storage areas.");
        }
        requireUniqueName(existing, name, null);

        areas.save(new StorageArea(profileId, branchId, name));
        return overview(user);
    }

    @Transactional
    public Overview renameArea(User user, UUID areaId, String rawName) {
        StorageArea area = area(areaId);
        access.requireListingManager(user, area.getSellerProfileId());

        String name = cleanName(rawName);
        requireUniqueName(areas.findByBranchIdAndStatusOrderByCreatedAtAsc(
                area.getBranchId(), StorageArea.Status.ACTIVE), name, area.getId());

        area.setName(name);
        areas.save(area);
        return overview(user);
    }

    /** Closes an area. It has to be empty first, so no stock is ever left out of sight. */
    @Transactional
    public Overview archiveArea(User user, UUID areaId) {
        StorageArea area = area(areaId);
        access.requireListingManager(user, area.getSellerProfileId());

        if (stored.unitsInArea(areaId) > 0) {
            throw new IllegalArgumentException(
                    "Move or write off the stock in " + area.getName() + " before closing it.");
        }
        area.setStatus(StorageArea.Status.ARCHIVED);
        areas.save(area);
        return overview(user);
    }

    /** A branch cannot be archived while stock is still kept in its storage areas. */
    @Transactional(readOnly = true)
    public void requireNoStoredStock(UUID branchId) {
        List<UUID> ids = areas.findByBranchIdAndStatusOrderByCreatedAtAsc(branchId, StorageArea.Status.ACTIVE)
                .stream().map(StorageArea::getId).toList();
        if (!ids.isEmpty() && stored.unitsInAreas(ids) > 0) {
            throw new IllegalArgumentException(
                    "This branch still has stock in its storage areas. Move or write it off first.");
        }
    }

    // ------------------------------------------------------------------
    // Moving and counting stock
    // ------------------------------------------------------------------

    /** Storage to sellable. The total stays the same. */
    @Transactional
    public Overview moveToSellable(User user, UUID productId, UUID areaId, int quantity, String rawNote) {
        checkQuantity(quantity);
        ProductListing listing = lock(productId);
        StorageArea area = usableArea(user, listing, areaId);

        ProductStorageStock row = row(listing, areaId);
        if (row.getQuantity() < quantity) {
            throw new IllegalArgumentException(
                    "There are only " + row.getQuantity() + " in " + area.getName() + ".");
        }

        String note = noteOr(rawNote, "From " + area.getName());
        changeArea(listing, area, row, -quantity, StockMovement.Reason.MOVED_TO_SELLABLE, note,
                user.getEmail(), null);
        stock.addFromStorage(listing, area.getBranchId(), quantity, user.getEmail(), note);
        return overview(user);
    }

    /** Sellable to storage. The units stop being available to buyers. */
    @Transactional
    public Overview moveToStorage(User user, UUID productId, UUID areaId, int quantity, String rawNote) {
        checkQuantity(quantity);
        ProductListing listing = lock(productId);
        StorageArea area = usableArea(user, listing, areaId);

        String note = noteOr(rawNote, "Put away in " + area.getName());
        // Fails if there are not that many sellable units at this branch.
        stock.removeToStorage(listing, area.getBranchId(), quantity, user.getEmail(), note);
        changeArea(listing, area, row(listing, areaId), quantity, StockMovement.Reason.MOVED_TO_STORAGE, note,
                user.getEmail(), null);
        return overview(user);
    }

    /** Damaged, lost or corrected units inside a storage area. */
    @Transactional
    public Overview adjust(User user, UUID productId, UUID areaId, int amount,
                           StockMovement.Reason reason, String rawNote) {
        if (amount == 0 || Math.abs(amount) > MAX_QUANTITY) {
            throw new IllegalArgumentException("Enter an amount other than zero.");
        }
        if (reason != StockMovement.Reason.DAMAGED && reason != StockMovement.Reason.CORRECTION) {
            throw new IllegalArgumentException("That reason cannot be chosen here.");
        }
        if (reason == StockMovement.Reason.DAMAGED && amount > 0) {
            throw new IllegalArgumentException("This reason must remove units.");
        }
        String note = clean(rawNote);
        if (reason == StockMovement.Reason.CORRECTION && note == null) {
            throw new IllegalArgumentException("Add a short note explaining the correction.");
        }

        ProductListing listing = lock(productId);
        StorageArea area = usableArea(user, listing, areaId);
        changeArea(listing, area, row(listing, areaId), amount, reason, note, user.getEmail(), null);
        return overview(user);
    }

    /** Set an area's exact count after counting the shelves. */
    @Transactional
    public Overview stocktake(User user, UUID productId, UUID areaId, int quantity, String rawNote) {
        if (quantity < 0 || quantity > MAX_QUANTITY) {
            throw new IllegalArgumentException("Enter a count between 0 and " + MAX_QUANTITY + ".");
        }
        String note = clean(rawNote);
        if (note == null) {
            throw new IllegalArgumentException("Add a note for the stocktake.");
        }

        ProductListing listing = lock(productId);
        StorageArea area = usableArea(user, listing, areaId);
        ProductStorageStock row = row(listing, areaId);

        int delta = quantity - row.getQuantity();
        if (delta == 0) {
            throw new IllegalArgumentException("The count matches the current stock.");
        }
        changeArea(listing, area, row, delta, StockMovement.Reason.STOCKTAKE, note, user.getEmail(), null);
        return overview(user);
    }

    // ------------------------------------------------------------------
    // Called by receiving stock. The caller already holds the listing row locked.
    // ------------------------------------------------------------------

    /** The area must belong to this seller, be open, and sit in the branch the stock is received at. */
    @Transactional(readOnly = true)
    public void validateReceiveTarget(UUID profileId, UUID branchId, UUID areaId) {
        StorageArea area = area(areaId);
        if (profileId == null || !profileId.equals(area.getSellerProfileId())) {
            throw new IllegalArgumentException("Storage area not found.");
        }
        if (area.getStatus() != StorageArea.Status.ACTIVE) {
            throw new IllegalArgumentException("This storage area is closed.");
        }
        if (branchId == null || !branchId.equals(area.getBranchId())) {
            throw new IllegalArgumentException("That storage area is not in the branch you are receiving at.");
        }
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void receiveIntoArea(ProductListing listing, UUID areaId, int quantity,
                                String actor, UUID receiptId, String note) {
        StorageArea area = area(areaId);
        changeArea(listing, area, row(listing, areaId), quantity, StockMovement.Reason.RESTOCK,
                note + " into " + area.getName(), actor, receiptId);
    }

    /** A receipt that went into storage was entered by mistake. Its units must still be there. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void reverseReceived(ProductListing listing, UUID areaId, int quantity,
                                String actor, UUID receiptId, String note) {
        StorageArea area = area(areaId);
        changeArea(listing, area, row(listing, areaId), -quantity, StockMovement.Reason.CORRECTION,
                note, actor, receiptId);
    }

    // ------------------------------------------------------------------

    private void changeArea(ProductListing listing, StorageArea area, ProductStorageStock row, int delta,
                            StockMovement.Reason reason, String note, String actor, UUID receiptId) {
        long next = (long) row.getQuantity() + delta;
        if (next < 0) {
            throw new IllegalArgumentException(
                    "Stock cannot go below zero. There are only " + row.getQuantity() + " in " + area.getName() + ".");
        }
        if (next > MAX_QUANTITY) {
            throw new IllegalArgumentException("That quantity is too large.");
        }
        row.setQuantity((int) next);
        stored.save(row);

        movements.save(new StockMovement(listing, area.getBranchId(), delta, (int) next, reason,
                note, actor, null, null, receiptId).inArea(area.getId()));
    }

    private ProductStorageStock row(ProductListing listing, UUID areaId) {
        return stored.findByProductListingIdAndStorageAreaId(listing.getId(), areaId)
                .orElseGet(() -> new ProductStorageStock(listing, areaId));
    }

    /** The area is open, belongs to the product's seller, and the person may manage that store's stock. */
    private StorageArea usableArea(User user, ProductListing listing, UUID areaId) {
        UUID profileId = listing.getSellerProfile() == null ? null : listing.getSellerProfile().getId();
        if (profileId == null) {
            throw new IllegalArgumentException("This product has no store to keep stock in.");
        }
        access.requireListingManager(user, profileId);

        StorageArea area = area(areaId);
        if (!profileId.equals(area.getSellerProfileId())) {
            throw new IllegalArgumentException("Storage area not found.");
        }
        if (area.getStatus() != StorageArea.Status.ACTIVE) {
            throw new IllegalArgumentException("This storage area is closed.");
        }
        return area;
    }

    private UUID profileOfBranch(User user, UUID branchId) {
        for (UUID profileId : access.profileIds(user)) {
            if (locations.findByIdAndSellerProfileId(branchId, profileId)
                    .filter(b -> b.getStatus() == StoreLocation.Status.ACTIVE).isPresent()) {
                return profileId;
            }
        }
        throw new IllegalArgumentException("Branch not found.");
    }

    private StorageArea area(UUID id) {
        return areas.findById(id).orElseThrow(() -> new IllegalArgumentException("Storage area not found."));
    }

    private ProductListing lock(UUID id) {
        return listings.findByIdForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Product not found."));
    }

    private static void checkQuantity(int quantity) {
        if (quantity < 1 || quantity > MAX_QUANTITY) {
            throw new IllegalArgumentException("Enter a quantity between 1 and " + MAX_QUANTITY + ".");
        }
    }

    private static String cleanName(String raw) {
        String name = raw == null ? "" : raw.trim().replaceAll("\\s+", " ");
        if (name.length() < 2 || name.length() > 60) {
            throw new IllegalArgumentException("Give the storage area a name of 2 to 60 characters.");
        }
        return name;
    }

    private static void requireUniqueName(List<StorageArea> existing, String name, UUID except) {
        boolean taken = existing.stream()
                .anyMatch(a -> !a.getId().equals(except) && a.getName().equalsIgnoreCase(name));
        if (taken) {
            throw new IllegalArgumentException("This branch already has a storage area called " + name + ".");
        }
    }

    private static String clean(String raw) {
        if (raw == null) return null;
        String t = raw.trim();
        if (t.isEmpty()) return null;
        return t.length() > 500 ? t.substring(0, 500) : t;
    }

    private static String noteOr(String raw, String fallback) {
        String note = clean(raw);
        return note == null ? fallback : note;
    }
}
