package com.mambesi.action.listing;

import com.mambesi.action.order.Order;
import com.mambesi.action.order.OrderService;
import com.mambesi.action.seller.SellerAccess;
import com.mambesi.action.seller.SellerProfile;
import com.mambesi.action.seller.SellerProfileService;
import com.mambesi.action.user.User;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.*;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/product-listings")
public class ProductListingController {

    private final ProductListingRepository listings;
    private final StockMovementRepository movements;
    private final StockService stock;
    private final OrderService orders;
    private final SellerProfileService sellerProfiles;
    private final SellerAccess sellerAccess;

    @Value("${stock.low-threshold:5}")
    private int lowThreshold;

    public ProductListingController(ProductListingRepository listings,
                                    StockMovementRepository movements,
                                    StockService stock,
                                    OrderService orders,
                                    SellerProfileService sellerProfiles,
                                    SellerAccess sellerAccess) {
        this.listings = listings;
        this.movements = movements;
        this.stock = stock;
        this.orders = orders;
        this.sellerProfiles = sellerProfiles;
        this.sellerAccess = sellerAccess;
    }

    public record CreateRequest(
            @NotBlank @Size(max = 200) String title,
            @NotBlank @Size(max = 10000) String description,
            @NotBlank @Size(max = 100) String category,
            @NotNull ProductListing.Condition condition,
            @NotNull @DecimalMin(value = "0.01") @Digits(integer = 17, fraction = 2) BigDecimal unitPrice,
            @NotNull @Min(1) Integer stockQuantity,
            @Size(max = 2000) String imageUrl
    ) {}

    /** imageUrl: null keeps the current image, blank removes it. */
    public record EditRequest(
            @NotBlank @Size(max = 200) String title,
            @NotBlank @Size(max = 10000) String description,
            @NotBlank @Size(max = 100) String category,
            @NotNull ProductListing.Condition condition,
            @NotNull @DecimalMin(value = "0.01") @Digits(integer = 17, fraction = 2) BigDecimal unitPrice,
            @Size(max = 2000) String imageUrl
    ) {}

    public record AdjustRequest(
            @NotNull @Min(-1000000) @Max(1000000) Integer amount,
            @NotNull StockMovement.Reason reason,
            @Size(max = 500) String note
    ) {}

    public record StocktakeRequest(
            @NotNull @Min(0) @Max(1000000) Integer quantity,
            @NotBlank @Size(max = 500) String note
    ) {}

    public record View(
            UUID id,
            String saleFormat,
            String title,
            String description,
            String category,
            ProductListing.Condition condition,
            BigDecimal unitPrice,
            int stockQuantity,
            String imageUrl,
            ProductListing.Status status,
            LocalDateTime createdAt,
            boolean lowStock
    ) {}

    public record Summary(long total, long drafts, long published, long lowStock, int lowThreshold) {}

    public record MovementView(
            UUID id,
            UUID listingId,
            String listingTitle,
            int delta,
            int quantityAfter,
            StockMovement.Reason reason,
            String note,
            String actorEmail,
            UUID orderId,
            LocalDateTime createdAt
    ) {}

    public record BuyRequest(@NotNull @Min(1) Integer quantity) {}

    public record BuyResponse(UUID orderId, double total, LocalDateTime paymentDeadline) {}

    @PostMapping("/{id}/buy")
    @Transactional
    public BuyResponse buy(
            @PathVariable UUID id,
            @Valid @RequestBody BuyRequest request,
            Authentication authentication
    ) {
        User buyer = (User) authentication.getPrincipal();

        ProductListing listing = listings.findByIdForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Listing not found."));

        boolean ownListing = listing.getSellerProfile() != null
                ? sellerAccess.isMember(buyer, listing.getSellerProfile().getId())
                : listing.getSeller().getId().equals(buyer.getId());

        if (ownListing) {
            throw new IllegalArgumentException("You cannot buy your own listing.");
        }

        Order order = orders.createOrderForBuyNow(listing, buyer, request.quantity());

        return new BuyResponse(order.getId(), order.getAgreedPrice(), order.getPaymentDeadline());
    }

    @PostMapping
    @Transactional
    public View create(
            @Valid @RequestBody CreateRequest request,
            Authentication authentication
    ) {
        User seller = (User) authentication.getPrincipal();

        ProductListing listing = new ProductListing();
        listing.setSeller(seller);
        SellerProfile profile = sellerProfiles.ensureProfile(seller, SellerProfile.Type.INDIVIDUAL);
        sellerAccess.requireListingManager(seller, profile.getId());
        listing.setSellerProfile(profile);
        listing.setTitle(request.title().trim());
        listing.setDescription(request.description().trim());
        listing.setCategory(request.category().trim());
        listing.setCondition(request.condition());
        listing.setUnitPrice(request.unitPrice().setScale(2, RoundingMode.UNNECESSARY));
        listing.setStockQuantity(request.stockQuantity());
        listing.setImageUrl(blankToNull(request.imageUrl()));

        ProductListing saved = listings.save(listing);
        stock.record(saved, saved.getStockQuantity(), StockMovement.Reason.INITIAL,
                "Listing created", seller.getEmail(), null);
        return view(saved);
    }

    @PutMapping("/{id}")
    @Transactional
    public View edit(
            @PathVariable UUID id,
            @Valid @RequestBody EditRequest request,
            Authentication authentication
    ) {
        User user = (User) authentication.getPrincipal();
        ProductListing listing = lockOwned(id, user);

        listing.setTitle(request.title().trim());
        listing.setDescription(request.description().trim());
        listing.setCategory(request.category().trim());
        listing.setCondition(request.condition());
        listing.setUnitPrice(request.unitPrice().setScale(2, RoundingMode.UNNECESSARY));
        if (request.imageUrl() != null) {
            listing.setImageUrl(blankToNull(request.imageUrl()));
        }
        return view(listings.save(listing));
    }

    @GetMapping("/mine")
    @Transactional(readOnly = true)
    public Page<View> mine(
            Authentication authentication,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) ProductListing.Status status,
            @RequestParam(defaultValue = "false") boolean lowStock
    ) {
        checkPaging(page, size);
        User seller = (User) authentication.getPrincipal();

        Pageable pageable = PageRequest.of(page, size,
                Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));

        Set<UUID> profileIds = sellerAccess.profileIds(seller);
        if (profileIds.isEmpty()) {
            return Page.empty(pageable);
        }

        Page<ProductListing> result;
        if (lowStock) {
            result = listings.findLowStock(profileIds, ProductListing.Status.PUBLISHED,
                    lowThreshold, pageable);
        } else if (status != null) {
            result = listings.findBySellerProfileIdInAndStatus(profileIds, status, pageable);
        } else {
            result = listings.findBySellerProfileIdIn(profileIds, pageable);
        }
        return result.map(this::view);
    }

    @GetMapping("/mine/summary")
    @Transactional(readOnly = true)
    public Summary summary(Authentication authentication) {
        User seller = (User) authentication.getPrincipal();
        Set<UUID> ids = sellerAccess.profileIds(seller);
        if (ids.isEmpty()) {
            return new Summary(0, 0, 0, 0, lowThreshold);
        }
        long drafts = listings.countBySellerProfileIdInAndStatus(ids, ProductListing.Status.DRAFT);
        long published = listings.countBySellerProfileIdInAndStatus(ids, ProductListing.Status.PUBLISHED);
        long low = listings.countLowStock(ids, ProductListing.Status.PUBLISHED, lowThreshold);
        return new Summary(drafts + published, drafts, published, low, lowThreshold);
    }

    @GetMapping("/mine/stock-movements")
    @Transactional(readOnly = true)
    public Page<MovementView> stockMovements(
            Authentication authentication,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) UUID listingId
    ) {
        checkPaging(page, size);
        User user = (User) authentication.getPrincipal();
        Pageable pageable = PageRequest.of(page, size);

        if (listingId != null) {
            ProductListing listing = listings.findById(listingId)
                    .orElseThrow(() -> new IllegalArgumentException("Listing not found."));
            boolean allowed = listing.getSellerProfile() != null
                    ? sellerAccess.isMember(user, listing.getSellerProfile().getId())
                    : listing.getSeller().getId().equals(user.getId());
            if (!allowed) {
                throw new SecurityException("You do not have access to this listing.");
            }
            return movements.findForListing(listingId, pageable).map(this::movementView);
        }

        Set<UUID> ids = sellerAccess.profileIds(user);
        if (ids.isEmpty()) {
            return Page.empty(pageable);
        }
        return movements.findForProfiles(ids, pageable).map(this::movementView);
    }

    @PostMapping("/{id}/stock-adjustments")
    @Transactional
    public View adjustStock(
            @PathVariable UUID id,
            @Valid @RequestBody AdjustRequest request,
            Authentication authentication
    ) {
        User user = (User) authentication.getPrincipal();
        return view(stock.adjust(user, id, request.amount(), request.reason(), request.note()));
    }

    @PostMapping("/{id}/stocktake")
    @Transactional
    public View stocktake(
            @PathVariable UUID id,
            @Valid @RequestBody StocktakeRequest request,
            Authentication authentication
    ) {
        User user = (User) authentication.getPrincipal();
        return view(stock.stocktake(user, id, request.quantity(), request.note()));
    }

    @PostMapping("/{id}/publish")
    @Transactional
    public View publish(@PathVariable UUID id, Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        ProductListing listing = lockOwned(id, user);
        if (listing.getStatus() == ProductListing.Status.PUBLISHED) {
            return view(listing);
        }
        listing.setStatus(ProductListing.Status.PUBLISHED);
        return view(listings.save(listing));
    }

    @PostMapping("/{id}/unpublish")
    @Transactional
    public View unpublish(@PathVariable UUID id, Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        ProductListing listing = lockOwned(id, user);
        if (listing.getStatus() == ProductListing.Status.DRAFT) {
            return view(listing);
        }
        // Unpaid orders already placed keep their reserved stock and can still be paid.
        listing.setStatus(ProductListing.Status.DRAFT);
        return view(listings.save(listing));
    }

    @GetMapping
    @Transactional(readOnly = true)
    public Page<View> browse(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        checkPaging(page, size);
        return listings.findByStatus(
                ProductListing.Status.PUBLISHED,
                PageRequest.of(page, size,
                        Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")))
        ).map(this::view);
    }

    // ---- helpers ----

    private ProductListing lockOwned(UUID id, User user) {
        ProductListing listing = listings.findByIdForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Listing not found."));
        if (listing.getSellerProfile() != null) {
            sellerAccess.requireListingManager(user, listing.getSellerProfile().getId());
        } else if (!listing.getSeller().getId().equals(user.getId())) {
            throw new IllegalArgumentException("You do not own this listing.");
        }
        return listing;
    }

    private void checkPaging(int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw new IllegalArgumentException(
                    "Page must be zero or greater. Page size must be between 1 and 100.");
        }
    }

    private String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private View view(ProductListing listing) {
        boolean low = listing.getStatus() == ProductListing.Status.PUBLISHED
                && listing.getStockQuantity() <= lowThreshold;
        return new View(
                listing.getId(),
                "BUY_NOW",
                listing.getTitle(),
                listing.getDescription(),
                listing.getCategory(),
                listing.getCondition(),
                listing.getUnitPrice(),
                listing.getStockQuantity(),
                listing.getImageUrl(),
                listing.getStatus(),
                listing.getCreatedAt(),
                low
        );
    }

    private MovementView movementView(StockMovement m) {
        return new MovementView(
                m.getId(),
                m.getProductListing().getId(),
                m.getProductListing().getTitle(),
                m.getDelta(),
                m.getQuantityAfter(),
                m.getReason(),
                m.getNote(),
                m.getActorEmail(),
                m.getOrderId(),
                m.getCreatedAt()
        );
    }
}