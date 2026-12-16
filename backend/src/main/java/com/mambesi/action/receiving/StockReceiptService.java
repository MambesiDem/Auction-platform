package com.mambesi.action.receiving;

import com.mambesi.action.listing.ProductListing;
import com.mambesi.action.listing.ProductListingRepository;
import com.mambesi.action.listing.StockMovement;
import com.mambesi.action.listing.StockMovementRepository;
import com.mambesi.action.listing.StockService;
import com.mambesi.action.seller.SellerAccess;
import com.mambesi.action.storage.StorageService;
import com.mambesi.action.user.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.*;

/** Records stock coming in, against the same stock that online and counter sales use. */
@Service
public class StockReceiptService {

    private static final Set<String> ROLES =
            Set.of("OWNER", "ADMINISTRATOR", "STORE_MANAGER");

    private static final BigDecimal MAX_COST = new BigDecimal("1000000");
    private static final int MAX_LINES = 50;
    private static final int MAX_QUANTITY = 1_000_000;

    public record LineInput(UUID productId, int quantity, BigDecimal unitCost) {}

    public record ReceiptInput(String requestKey, UUID branchId, StockReceipt.Source source,
                               String supplierName, String reference, String note,
                               List<LineInput> lines, UUID storageAreaId) {
        /** A receipt into the sellable stock, as before. */
        public ReceiptInput(String requestKey, UUID branchId, StockReceipt.Source source,
                            String supplierName, String reference, String note,
                            List<LineInput> lines) {
            this(requestKey, branchId, source, supplierName, reference, note, lines, null);
        }
    }

    private final StockReceiptRepository receipts;
    private final ProductListingRepository listings;
    private final StockMovementRepository movements;
    private final StockService stock;
    private final SellerAccess access;
    private final StorageService storage;

    public StockReceiptService(StockReceiptRepository receipts,
                               ProductListingRepository listings,
                               StockMovementRepository movements,
                               StockService stock,
                               SellerAccess access,
                               StorageService storage) {
        this.receipts = receipts;
        this.listings = listings;
        this.movements = movements;
        this.stock = stock;
        this.access = access;
        this.storage = storage;
    }

    @Transactional
    public StockReceipt record(User user, ReceiptInput input) {
        String key = input.requestKey() == null ? "" : input.requestKey().trim();
        if (key.isEmpty() || key.length() > 64) {
            throw new IllegalArgumentException("The receipt is missing its request code.");
        }

        // A repeated tap or a retry gives back the receipt already recorded.
        Optional<StockReceipt> existing = receipts.findByRequestKey(key);
        if (existing.isPresent()) {
            if (!existing.get().getReceivedById().equals(user.getId())) {
                throw new IllegalArgumentException("That request code is not valid.");
            }
            return existing.get();
        }

        List<LineInput> lines = input.lines();
        if (lines == null || lines.isEmpty()) {
            throw new IllegalArgumentException("Add at least one product.");
        }
        if (lines.size() > MAX_LINES) {
            throw new IllegalArgumentException("A receipt can have at most " + MAX_LINES + " lines.");
        }
        if (input.source() == null) {
            throw new IllegalArgumentException("Say where the stock came from.");
        }

        SortedSet<UUID> ids = new TreeSet<>();
        for (LineInput line : lines) {
            if (line.productId() == null) {
                throw new IllegalArgumentException("A line has no product.");
            }
            ids.add(line.productId());
        }
        Map<UUID, ProductListing> locked = new HashMap<>();
        for (UUID id : ids) {
            locked.put(id, listings.findByIdForUpdate(id)
                    .orElseThrow(() -> new IllegalArgumentException("Product not found.")));
        }

        ProductListing first = locked.get(ids.first());
        UUID sellerId = first.getSeller().getId();
        UUID profileId = first.getSellerProfile() == null ? null : first.getSellerProfile().getId();

        for (ProductListing listing : locked.values()) {
            UUID listingProfile = listing.getSellerProfile() == null
                    ? null : listing.getSellerProfile().getId();
            if (!sellerId.equals(listing.getSeller().getId())
                    || !Objects.equals(profileId, listingProfile)) {
                throw new IllegalArgumentException("All products on a receipt must belong to one seller.");
            }
        }
        requireRole(user, sellerId, profileId,
                "You do not have permission to receive stock for this seller.");

        // Stock can be put straight into a storage area instead of the sellable stock.
        UUID areaId = input.storageAreaId();
        if (areaId != null) {
            storage.validateReceiveTarget(profileId, input.branchId(), areaId);
        }

        StockReceipt receipt = new StockReceipt();
        receipt.setSellerId(sellerId);
        receipt.setSellerProfileId(profileId);
        receipt.setBranchId(input.branchId());
        receipt.setStorageAreaId(areaId);
        receipt.setSource(input.source());
        receipt.setSupplierName(clean(input.supplierName(), 150));
        receipt.setReference(clean(input.reference(), 100));
        receipt.setNote(clean(input.note(), 500));
        receipt.setRequestKey(key);
        receipt.setReceivedById(user.getId());
        receipt.setReceivedBy(user.getEmail());

        for (LineInput line : lines) {
            if (line.quantity() < 1 || line.quantity() > MAX_QUANTITY) {
                throw new IllegalArgumentException("Quantities must be between 1 and " + MAX_QUANTITY + ".");
            }
            BigDecimal cost = line.unitCost();
            if (cost != null && (cost.signum() < 0 || cost.compareTo(MAX_COST) > 0
                    || cost.stripTrailingZeros().scale() > 2)) {
                throw new IllegalArgumentException(
                        "Costs must be between R0 and R1,000,000, with at most two decimals.");
            }
            ProductListing listing = locked.get(line.productId());
            receipt.addLine(new StockReceiptLine(listing.getId(), listing.getTitle(),
                    line.quantity(), cost == null ? null : cost.setScale(2)));
        }

        int seq = receipts.nextReceiptSeq(sellerId);
        receipt.setReceiptSeq(seq);
        receipt.setReceiptNumber(String.format("R-%06d", seq));

        StockReceipt saved = receipts.save(receipt);

        for (StockReceiptLine line : saved.getLines()) {
            ProductListing listing = locked.get(line.getProductListingId());
            String note = "Stock received " + saved.getReceiptNumber();
            if (areaId != null) {
                storage.receiveIntoArea(listing, areaId, line.getQuantity(), user.getEmail(), saved.getId(), note);
            } else {
                stock.recordReceipt(listing, input.branchId(),
                        line.getQuantity(), user.getEmail(), saved.getId(), note);
            }
        }
        return saved;
    }

    /** Takes a receipt back out, for one entered by mistake. Needs the units to still be in stock. */
    @Transactional
    public StockReceipt reverse(User user, UUID receiptId, String rawReason) {
        String reason = clean(rawReason, 500);
        if (reason == null) {
            throw new IllegalArgumentException("Say why the receipt is being reversed.");
        }

        StockReceipt receipt = receipts.findByIdForUpdate(receiptId)
                .orElseThrow(() -> new IllegalArgumentException("Receipt not found."));
        requireRole(user, receipt.getSellerId(), receipt.getSellerProfileId(),
                "You do not have permission to reverse this receipt.");

        if (receipt.getStatus() == StockReceipt.Status.REVERSED) {
            throw new IllegalArgumentException("This receipt has already been reversed.");
        }

        List<StockMovement> added = movements.findByReceiptIdAndReason(
                receipt.getId(), StockMovement.Reason.RESTOCK);

        SortedSet<UUID> ids = new TreeSet<>();
        for (StockMovement movement : added) {
            ids.add(movement.getProductListing().getId());
        }
        Map<UUID, ProductListing> locked = new HashMap<>();
        for (UUID id : ids) {
            listings.findByIdForUpdate(id).ifPresent(listing -> locked.put(id, listing));
        }

        for (StockMovement movement : added) {
            ProductListing listing = locked.get(movement.getProductListing().getId());
            if (listing == null) continue;
            String note = "Receipt " + receipt.getReceiptNumber() + " reversed: " + reason;
            try {
                if (movement.getStorageAreaId() != null) {
                    storage.reverseReceived(listing, movement.getStorageAreaId(), movement.getDelta(),
                            user.getEmail(), receipt.getId(), note);
                } else {
                    stock.reverseReceipt(listing, movement.getBranchId(), movement.getDelta(),
                            user.getEmail(), receipt.getId(), note);
                }
            } catch (IllegalArgumentException e) {
                throw new IllegalArgumentException(
                        "This receipt cannot be reversed because some of its stock has already "
                                + "been sold or moved. Use a stock correction instead.");
            }
        }

        receipt.markReversed(reason, user.getEmail());
        return receipts.save(receipt);
    }

    @Transactional(readOnly = true)
    public Page<StockReceipt> mine(User user, int page, int size) {
        Set<UUID> profileIds = new HashSet<>(access.profileIds(user));
        // An empty list does not work in the query, so a code that matches nothing stands in.
        if (profileIds.isEmpty()) profileIds.add(UUID.randomUUID());

        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100));
        Page<StockReceipt> result = receipts.findForSeller(user.getId(), profileIds, pageable);
        result.getContent().forEach(receipt -> receipt.getLines().size());
        return result;
    }

    private void requireRole(User user, UUID sellerId, UUID profileId, String message) {
        String role = null;
        if (profileId != null) {
            role = access.membership(user, profileId).map(m -> m.getRole().name()).orElse(null);
        } else if (sellerId.equals(user.getId())) {
            role = "OWNER";
        }
        if (role == null || !ROLES.contains(role)) {
            throw new SecurityException(message);
        }
    }

    private static String clean(String raw, int max) {
        if (raw == null) return null;
        String t = raw.trim();
        if (t.isEmpty()) return null;
        return t.length() > max ? t.substring(0, max) : t;
    }
}
