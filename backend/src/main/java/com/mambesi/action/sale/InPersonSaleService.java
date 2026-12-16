package com.mambesi.action.sale;

import com.mambesi.action.listing.ProductListing;
import com.mambesi.action.listing.ProductListingRepository;
import com.mambesi.action.listing.StockMovement;
import com.mambesi.action.listing.StockMovementRepository;
import com.mambesi.action.listing.StockService;
import com.mambesi.action.seller.SellerAccess;
import com.mambesi.action.seller.SellerProfile;
import com.mambesi.action.user.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.*;

/** Records sales made face to face, against the same stock that online buyers use. */
@Service
public class InPersonSaleService {

    private static final Set<String> SELL_ROLES =
            Set.of("OWNER", "ADMINISTRATOR", "STORE_MANAGER", "SALES");
    private static final Set<String> VOID_ROLES =
            Set.of("OWNER", "ADMINISTRATOR", "STORE_MANAGER");

    private static final BigDecimal MAX_PRICE = new BigDecimal("1000000");
    private static final int MAX_LINES = 50;
    private static final int MAX_QUANTITY = 10_000;

    public record LineInput(UUID productId, int quantity, BigDecimal unitPrice) {}

    public record SaleInput(String requestKey, UUID branchId, InPersonSale.Payment paymentMethod,
                            String customerName, String customerPhone, List<LineInput> lines) {}

    private final InPersonSaleRepository sales;
    private final ProductListingRepository listings;
    private final StockMovementRepository movements;
    private final StockService stock;
    private final SellerAccess access;

    public InPersonSaleService(InPersonSaleRepository sales,
                               ProductListingRepository listings,
                               StockMovementRepository movements,
                               StockService stock,
                               SellerAccess access) {
        this.sales = sales;
        this.listings = listings;
        this.movements = movements;
        this.stock = stock;
        this.access = access;
    }

    @Transactional
    public InPersonSale record(User user, SaleInput input) {
        String key = input.requestKey() == null ? "" : input.requestKey().trim();
        if (key.isEmpty() || key.length() > 64) {
            throw new IllegalArgumentException("The sale is missing its request code.");
        }

        // A repeated tap or a retry gives back the sale already recorded.
        Optional<InPersonSale> existing = sales.findByRequestKey(key);
        if (existing.isPresent()) {
            if (!existing.get().getRecordedById().equals(user.getId())) {
                throw new IllegalArgumentException("That request code is not valid.");
            }
            return existing.get();
        }

        List<LineInput> lines = input.lines();
        if (lines == null || lines.isEmpty()) {
            throw new IllegalArgumentException("Add at least one product to the sale.");
        }
        if (lines.size() > MAX_LINES) {
            throw new IllegalArgumentException("A sale can have at most " + MAX_LINES + " lines.");
        }
        if (input.paymentMethod() == null) {
            throw new IllegalArgumentException("Choose how the customer paid.");
        }

        // Lock the products in a fixed order so two sales cannot wait on each other forever.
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
                throw new IllegalArgumentException("All products on a sale must belong to one seller.");
            }
        }
        requireRole(user, sellerId, profileId, SELL_ROLES,
                "You do not have permission to record sales for this seller.");

        // Counter sales are a business feature. Individual sellers sell online.
        if (first.getSellerProfile() != null
                && first.getSellerProfile().getSellerType() == SellerProfile.Type.INDIVIDUAL) {
            throw new SecurityException(
                    "Counter sales are for business sellers. Individual sellers sell online.");
        }

        InPersonSale sale = new InPersonSale();
        sale.setSellerId(sellerId);
        sale.setSellerProfileId(profileId);
        sale.setBranchId(input.branchId());
        sale.setPaymentMethod(input.paymentMethod());
        sale.setCustomerName(clean(input.customerName(), 120));
        sale.setCustomerPhone(clean(input.customerPhone(), 30));
        sale.setRequestKey(key);
        sale.setRecordedById(user.getId());
        sale.setRecordedBy(user.getEmail());

        BigDecimal total = BigDecimal.ZERO;
        for (LineInput line : lines) {
            if (line.quantity() < 1 || line.quantity() > MAX_QUANTITY) {
                throw new IllegalArgumentException("Quantities must be between 1 and " + MAX_QUANTITY + ".");
            }
            ProductListing listing = locked.get(line.productId());
            BigDecimal price = line.unitPrice() == null ? listing.getUnitPrice() : line.unitPrice();
            if (price.signum() < 0 || price.compareTo(MAX_PRICE) > 0
                    || price.stripTrailingZeros().scale() > 2) {
                throw new IllegalArgumentException(
                        "Prices must be between R0 and R1,000,000, with at most two decimals.");
            }
            InPersonSaleLine saved = new InPersonSaleLine(listing.getId(), listing.getTitle(),
                    price.setScale(2), line.quantity());
            sale.addLine(saved);
            total = total.add(saved.getLineTotal());
        }
        sale.setTotal(total);

        int seq = sales.nextReceiptSeq(sellerId);
        sale.setReceiptSeq(seq);
        sale.setReceiptNumber(String.format("S-%06d", seq));

        InPersonSale saved = sales.save(sale);

        for (InPersonSaleLine line : saved.getLines()) {
            stock.recordInPersonSale(locked.get(line.getProductListingId()), input.branchId(),
                    line.getQuantity(), user.getEmail(), saved.getId(),
                    "In-person sale " + saved.getReceiptNumber());
        }
        return saved;
    }

    /** Cancels a sale and puts its units back in stock. */
    @Transactional
    public InPersonSale voidSale(User user, UUID saleId, String rawReason) {
        String reason = clean(rawReason, 500);
        if (reason == null) {
            throw new IllegalArgumentException("Say why the sale is being voided.");
        }

        InPersonSale sale = sales.findByIdForUpdate(saleId)
                .orElseThrow(() -> new IllegalArgumentException("Sale not found."));
        requireRole(user, sale.getSellerId(), sale.getSellerProfileId(), VOID_ROLES,
                "You do not have permission to void this sale.");

        if (sale.getStatus() == InPersonSale.Status.VOIDED) {
            throw new IllegalArgumentException("This sale has already been voided.");
        }

        List<StockMovement> taken = movements.findBySaleIdAndReason(
                sale.getId(), StockMovement.Reason.SOLD_IN_STORE);

        SortedSet<UUID> ids = new TreeSet<>();
        for (StockMovement movement : taken) {
            ids.add(movement.getProductListing().getId());
        }
        Map<UUID, ProductListing> locked = new HashMap<>();
        for (UUID id : ids) {
            listings.findByIdForUpdate(id).ifPresent(listing -> locked.put(id, listing));
        }

        for (StockMovement movement : taken) {
            ProductListing listing = locked.get(movement.getProductListing().getId());
            if (listing == null) continue;
            stock.restoreFromVoidedSale(listing, movement.getBranchId(), -movement.getDelta(),
                    user.getEmail(), sale.getId(),
                    "Sale " + sale.getReceiptNumber() + " voided: " + reason);
        }

        sale.markVoided(reason, user.getEmail());
        return sales.save(sale);
    }

    @Transactional(readOnly = true)
    public InPersonSale get(User user, UUID saleId) {
        InPersonSale sale = sales.findById(saleId)
                .orElseThrow(() -> new IllegalArgumentException("Sale not found."));
        requireRole(user, sale.getSellerId(), sale.getSellerProfileId(), SELL_ROLES,
                "You do not have access to this sale.");
        sale.getLines().size();
        return sale;
    }

    @Transactional(readOnly = true)
    public Page<InPersonSale> mine(User user, int page, int size) {
        Set<UUID> profileIds = new HashSet<>(access.profileIds(user));
        // An empty list does not work in the query, so a code that matches nothing stands in.
        if (profileIds.isEmpty()) profileIds.add(UUID.randomUUID());

        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100));
        Page<InPersonSale> result = sales.findForSeller(user.getId(), profileIds, pageable);
        result.getContent().forEach(sale -> sale.getLines().size());
        return result;
    }

    private void requireRole(User user, UUID sellerId, UUID profileId,
                             Set<String> allowed, String message) {
        String role = null;
        if (profileId != null) {
            role = access.membership(user, profileId).map(m -> m.getRole().name()).orElse(null);
        } else if (sellerId.equals(user.getId())) {
            role = "OWNER";
        }
        if (role == null || !allowed.contains(role)) {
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
