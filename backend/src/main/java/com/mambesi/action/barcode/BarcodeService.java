package com.mambesi.action.barcode;

import com.mambesi.action.listing.ProductListing;
import com.mambesi.action.listing.ProductListingRepository;
import com.mambesi.action.seller.SellerAccess;
import com.mambesi.action.user.User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/** Barcodes for products: scan the manufacturer's code, or make one here and print a label. */
@Service
public class BarcodeService {

    private static final Pattern VALID = Pattern.compile("^[A-Za-z0-9._/-]{4,48}$");
    private static final int MAX_PER_PRODUCT = 10;
    private static final SecureRandom RANDOM = new SecureRandom();

    public record BarcodeView(UUID id, String code, boolean internal) {}

    public record ProductHit(UUID id, String title, String imageUrl, String status,
                             java.math.BigDecimal unitPrice, int stockQuantity, String code) {}

    private final ProductBarcodeRepository barcodes;
    private final ProductListingRepository listings;
    private final SellerAccess access;

    public BarcodeService(ProductBarcodeRepository barcodes, ProductListingRepository listings,
                          SellerAccess access) {
        this.barcodes = barcodes;
        this.listings = listings;
        this.access = access;
    }

    @Transactional(readOnly = true)
    public List<BarcodeView> list(User user, UUID productId) {
        ProductListing listing = product(productId);
        requireMember(user, listing);
        return views(productId);
    }

    @Transactional
    public List<BarcodeView> add(User user, UUID productId, String rawCode) {
        ProductListing listing = product(productId);
        requireManager(user, listing);

        String code = rawCode == null ? "" : rawCode.trim();
        if (!VALID.matcher(code).matches()) {
            throw new IllegalArgumentException(
                    "A barcode has 4 to 48 letters, numbers, dots, dashes or slashes.");
        }
        save(listing, code, false);
        return views(productId);
    }

    @Transactional
    public List<BarcodeView> generate(User user, UUID productId) {
        ProductListing listing = product(productId);
        requireManager(user, listing);

        UUID profileId = profileId(listing);
        for (int attempt = 0; attempt < 30; attempt++) {
            String code = newInternalCode();
            if (!barcodes.existsBySellerProfileIdAndCode(profileId, code)) {
                save(listing, code, true);
                return views(productId);
            }
        }
        throw new IllegalStateException("Could not make a new barcode. Try again.");
    }

    @Transactional
    public List<BarcodeView> remove(User user, UUID barcodeId) {
        ProductBarcode barcode = barcodes.findById(barcodeId)
                .orElseThrow(() -> new IllegalArgumentException("Barcode not found."));
        ProductListing listing = product(barcode.getProductListingId());
        requireManager(user, listing);
        barcodes.delete(barcode);
        barcodes.flush();
        return views(listing.getId());
    }

    /** The product a scanned code belongs to, among the stores this person works for. */
    @Transactional(readOnly = true)
    public ProductHit lookup(User user, String rawCode) {
        String code = rawCode == null ? "" : rawCode.trim();
        Set<UUID> profileIds = access.profileIds(user);
        if (code.isEmpty() || profileIds.isEmpty()) {
            throw new IllegalArgumentException("No product has that barcode.");
        }
        ProductBarcode barcode = barcodes.findBySellerProfileIdInAndCode(profileIds, code)
                .orElseThrow(() -> new IllegalArgumentException("No product has that barcode."));
        ProductListing p = product(barcode.getProductListingId());
        return new ProductHit(p.getId(), p.getTitle(), p.getImageUrl(), p.getStatus().name(),
                p.getUnitPrice(), p.getStockQuantity(), code);
    }

    /** EAN-13 in the 200 to 299 range, which is set aside for a shop's own codes. */
    static String newInternalCode() {
        StringBuilder digits = new StringBuilder("2");
        for (int i = 0; i < 11; i++) {
            digits.append(RANDOM.nextInt(10));
        }
        return digits + String.valueOf(checkDigit(digits.toString()));
    }

    /** The EAN-13 check digit for the first twelve digits. */
    static int checkDigit(String twelve) {
        int sum = 0;
        for (int i = 0; i < 12; i++) {
            int digit = twelve.charAt(i) - '0';
            sum += (i % 2 == 0) ? digit : digit * 3;
        }
        return (10 - sum % 10) % 10;
    }

    private void save(ProductListing listing, String code, boolean internal) {
        UUID profileId = profileId(listing);
        if (barcodes.existsBySellerProfileIdAndCode(profileId, code)) {
            throw new IllegalArgumentException("That barcode is already used by a product in your store.");
        }
        if (barcodes.findByProductListingIdOrderByCreatedAtAsc(listing.getId()).size() >= MAX_PER_PRODUCT) {
            throw new IllegalArgumentException("A product can have up to " + MAX_PER_PRODUCT + " barcodes.");
        }
        barcodes.save(new ProductBarcode(profileId, listing.getId(), code, internal));
        barcodes.flush();
    }

    private List<BarcodeView> views(UUID productId) {
        return barcodes.findByProductListingIdOrderByCreatedAtAsc(productId).stream()
                .map(b -> new BarcodeView(b.getId(), b.getCode(), b.isInternal()))
                .toList();
    }

    private ProductListing product(UUID id) {
        return listings.findById(id).orElseThrow(() -> new IllegalArgumentException("Product not found."));
    }

    private UUID profileId(ProductListing listing) {
        if (listing.getSellerProfile() == null) {
            throw new IllegalArgumentException("This product has no store.");
        }
        return listing.getSellerProfile().getId();
    }

    private void requireManager(User user, ProductListing listing) {
        access.requireListingManager(user, profileId(listing));
    }

    private void requireMember(User user, ProductListing listing) {
        if (!access.isMember(user, profileId(listing))) {
            throw new SecurityException("You do not work for this seller.");
        }
    }
}
