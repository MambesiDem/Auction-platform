package com.mambesi.action.listing;

import com.mambesi.action.location.StoreLocation;
import com.mambesi.action.location.StoreLocationRepository;
import com.mambesi.action.order.Order;
import com.mambesi.action.order.OrderService;
import com.mambesi.action.seller.SellerAccess;
import com.mambesi.action.seller.SellerProfile;
import com.mambesi.action.seller.SellerProfileService;
import com.mambesi.action.storage.StorageService;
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
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/product-listings")
public class ProductListingController {

    private final ProductListingRepository listings;
    private final StockMovementRepository movements;
    private final StockService stock;
    private final StoreLocationRepository locations;
    private final OrderService orders;
    private final SellerProfileService sellerProfiles;
    private final SellerAccess sellerAccess;
    private final StorageService storage;

    @Value("${stock.low-threshold:5}")
    private int lowThreshold;

    public ProductListingController(ProductListingRepository listings,
                                    StockMovementRepository movements,
                                    StockService stock,
                                    StoreLocationRepository locations,
                                    OrderService orders,
                                    SellerProfileService sellerProfiles,
                                    SellerAccess sellerAccess,
                                    StorageService storage) {
        this.listings = listings;
        this.movements = movements;
        this.stock = stock;
        this.locations = locations;
        this.orders = orders;
        this.sellerProfiles = sellerProfiles;
        this.sellerAccess = sellerAccess;
        this.storage = storage;
    }

    public record CreateRequest(
            @NotBlank @Size(max = 200) String title,
            @NotBlank @Size(max = 10000) String description,
            @NotBlank @Size(max = 100) String category,
            @NotNull ProductListing.Condition condition,
            @NotNull @DecimalMin(value = "0.01") @Digits(integer = 17, fraction = 2) BigDecimal unitPrice,
            @NotNull @Min(0) @Max(1000000) Integer stockQuantity,
            @Size(max = 2000) String imageUrl,
            @Size(max = 6) List<@Size(max = 2000) String> imageUrls
    ) {}

    /** Optional body of publish: bring units out of a storage area first. */
    public record PublishRequest(UUID storageAreaId, @Min(1) @Max(1000000) Integer quantity) {}

    /** imageUrl: null keeps the current image, blank removes it. */
    public record EditRequest(
            @NotBlank @Size(max = 200) String title,
            @NotBlank @Size(max = 10000) String description,
            @NotBlank @Size(max = 100) String category,
            @NotNull ProductListing.Condition condition,
            @NotNull @DecimalMin(value = "0.01") @Digits(integer = 17, fraction = 2) BigDecimal unitPrice,
            @Size(max = 2000) String imageUrl,
            @Size(max = 6) List<@Size(max = 2000) String> imageUrls
    ) {}

    public record AdjustRequest(
            UUID branchId,
            @NotNull @Min(-1000000) @Max(1000000) Integer amount,
            @NotNull StockMovement.Reason reason,
            @Size(max = 500) String note
    ) {}

    public record StocktakeRequest(
            UUID branchId,
            @NotNull @Min(0) @Max(1000000) Integer quantity,
            @NotBlank @Size(max = 500) String note
    ) {}

    /** branches is filled for the owner's own lists and left null for public browsing. */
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
            boolean lowStock,
            List<StockService.BucketView> branches,
            UUID sellerProfileId,
            String sellerSlug,
            String sellerName,
            String sellerType,
            boolean sellerVerified,
            UUID variantGroupId,
            String variantLabel,
            List<String> imageUrls
    ) {}

    public record VariantRequest(
            @NotBlank @Size(max = 80) String label,
            @Size(max = 80) String sourceLabel
    ) {}

    /** What a buyer picks between: the other sizes or colours of the same product. */
    public record VariantOption(UUID id, String label, BigDecimal unitPrice, int stockQuantity,
                                String imageUrl, boolean current) {}

    public record BranchOption(UUID id, String name, boolean main) {}

    public record Summary(long total, long drafts, long published, long lowStock,
                          int lowThreshold, List<BranchOption> branches) {}

    public record MovementView(
            UUID id,
            UUID listingId,
            String listingTitle,
            UUID branchId,
            String branchName,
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
        applyGallery(listing, request.imageUrls());

        ProductListing saved = listings.save(listing);
        stock.recordInitial(saved, seller.getEmail());
        return withBranches(saved);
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
        applyGallery(listing, request.imageUrls());
        return withBranches(listings.save(listing));
    }

    @GetMapping("/mine")
    @Transactional(readOnly = true)
    public Page<View> mine(
            Authentication authentication,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) ProductListing.Status status,
            @RequestParam(defaultValue = "false") boolean lowStock,
            @RequestParam(required = false) String q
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
        String term = q == null ? "" : q.trim().toLowerCase().replace("%", "").replace("_", "");
        if (!term.isEmpty()) {
            if (term.length() > 100) {
                throw new IllegalArgumentException("Search for 100 characters or fewer.");
            }
            result = listings.searchMine(profileIds,
                    lowStock ? List.of(ProductListing.Status.PUBLISHED)
                            : status != null ? List.of(status) : List.of(ProductListing.Status.values()),
                    lowStock ? lowThreshold : Integer.MAX_VALUE,
                    "%" + term + "%", pageable);
        } else if (lowStock) {
            result = listings.findLowStock(profileIds, ProductListing.Status.PUBLISHED,
                    lowThreshold, pageable);
        } else if (status != null) {
            result = listings.findBySellerProfileIdInAndStatus(profileIds, status, pageable);
        } else {
            result = listings.findBySellerProfileIdIn(profileIds, pageable);
        }

        Map<UUID, List<StockService.BucketView>> branches = stock.breakdown(result.getContent());
        return result.map(l -> view(l, branches.get(l.getId())));
    }

    @GetMapping("/mine/summary")
    @Transactional(readOnly = true)
    public Summary summary(Authentication authentication) {
        User seller = (User) authentication.getPrincipal();
        Set<UUID> ids = sellerAccess.profileIds(seller);
        if (ids.isEmpty()) {
            return new Summary(0, 0, 0, 0, lowThreshold, List.of());
        }

        long drafts = listings.countBySellerProfileIdInAndStatus(ids, ProductListing.Status.DRAFT);
        long published = listings.countBySellerProfileIdInAndStatus(ids, ProductListing.Status.PUBLISHED);
        long low = listings.countLowStock(ids, ProductListing.Status.PUBLISHED, lowThreshold);

        List<BranchOption> options = new ArrayList<>();
        for (UUID profileId : ids) {
            for (StoreLocation branch : locations
                    .findBySellerProfileIdAndStatusOrderByDefaultLocationDescCreatedAtAsc(
                            profileId, StoreLocation.Status.ACTIVE)) {
                options.add(new BranchOption(branch.getId(), branch.getName(),
                        branch.isDefaultLocation()));
            }
        }

        return new Summary(drafts + published, drafts, published, low, lowThreshold, options);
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

        Page<StockMovement> result;

        if (listingId != null) {
            ProductListing listing = listings.findById(listingId)
                    .orElseThrow(() -> new IllegalArgumentException("Listing not found."));
            boolean allowed = listing.getSellerProfile() != null
                    ? sellerAccess.isMember(user, listing.getSellerProfile().getId())
                    : listing.getSeller().getId().equals(user.getId());
            if (!allowed) {
                throw new SecurityException("You do not have access to this listing.");
            }
            result = movements.findForListing(listingId, pageable);
        } else {
            Set<UUID> ids = sellerAccess.profileIds(user);
            if (ids.isEmpty()) {
                return Page.empty(pageable);
            }
            result = movements.findForProfiles(ids, pageable);
        }

        Set<UUID> branchIds = result.getContent().stream()
                .map(StockMovement::getBranchId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<UUID, String> names = locations.findAllById(branchIds).stream()
                .collect(Collectors.toMap(StoreLocation::getId, StoreLocation::getName));

        return result.map(m -> movementView(m, names));
    }

    @PostMapping("/{id}/stock-adjustments")
    @Transactional
    public View adjustStock(
            @PathVariable UUID id,
            @Valid @RequestBody AdjustRequest request,
            Authentication authentication
    ) {
        User user = (User) authentication.getPrincipal();
        return withBranches(stock.adjust(user, id, request.branchId(), request.amount(),
                request.reason(), request.note()));
    }

    @PostMapping("/{id}/stocktake")
    @Transactional
    public View stocktake(
            @PathVariable UUID id,
            @Valid @RequestBody StocktakeRequest request,
            Authentication authentication
    ) {
        User user = (User) authentication.getPrincipal();
        return withBranches(stock.stocktake(user, id, request.branchId(),
                request.quantity(), request.note()));
    }

    @PostMapping("/{id}/publish")
    @Transactional
    public View publish(@PathVariable UUID id,
                        @Valid @RequestBody(required = false) PublishRequest request,
                        Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        ProductListing listing = lockOwned(id, user);
        if (listing.getStatus() == ProductListing.Status.PUBLISHED) {
            return withBranches(listing);
        }
        // "Use existing stock": units kept in a storage area become sellable, then it goes live.
        if (request != null && request.storageAreaId() != null) {
            if (request.quantity() == null) {
                throw new IllegalArgumentException("Enter how many units to put on sale.");
            }
            storage.moveToSellable(user, id, request.storageAreaId(), request.quantity(),
                    "Put on sale when published");
        }
        if (listing.getStockQuantity() < 1) {
            throw new IllegalArgumentException(
                    "This product has no stock to sell yet. Receive stock first, or use stock from a storage area.");
        }
        listing.setStatus(ProductListing.Status.PUBLISHED);
        return withBranches(listings.save(listing));
    }

    @PostMapping("/{id}/unpublish")
    @Transactional
    public View unpublish(@PathVariable UUID id, Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        ProductListing listing = lockOwned(id, user);
        if (listing.getStatus() == ProductListing.Status.DRAFT) {
            return withBranches(listing);
        }
        // Unpaid orders already placed keep their reserved stock and can still be paid.
        listing.setStatus(ProductListing.Status.DRAFT);
        return withBranches(listings.save(listing));
    }

    @GetMapping
    @Transactional(readOnly = true)
    public Page<View> browse(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String seller
    ) {
        checkPaging(page, size);
        Pageable pageable = PageRequest.of(page, size,
                Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));

        Page<ProductListing> result = (seller == null || seller.isBlank())
                ? listings.browse(ProductListing.Status.PUBLISHED, pageable)
                : listings.browseSeller(
                ProductListing.Status.PUBLISHED, seller.trim(), pageable);

        return result.map(l -> view(l, null));
    }

    /**
     * Adds a variant of this product, such as another size or colour. It starts as a draft with no
     * stock and the same details. The first time, the product being copied needs a label too.
     */
    @PostMapping("/{id}/variants")
    @Transactional
    public View addVariant(@PathVariable UUID id, @Valid @RequestBody VariantRequest request,
                           Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        ProductListing source = lockOwned(id, user);

        String label = cleanLabel(request.label());
        if (label == null) throw new IllegalArgumentException("Give the new variant a name, such as Size M.");

        if (source.getVariantGroupId() == null) {
            String sourceLabel = cleanLabel(request.sourceLabel());
            if (sourceLabel == null) {
                throw new IllegalArgumentException(
                        "Name this product's own variant too, such as Size S, so buyers can tell them apart.");
            }
            source.setVariantGroupId(UUID.randomUUID());
            source.setVariantLabel(sourceLabel);
            listings.save(source);
        }

        UUID group = source.getVariantGroupId();
        for (ProductListing sibling : listings.findByVariantGroupIdOrderByCreatedAtAsc(group)) {
            if (label.equalsIgnoreCase(sibling.getVariantLabel())) {
                throw new IllegalArgumentException("This product already has a variant called " + label + ".");
            }
        }

        ProductListing copy = new ProductListing();
        copy.setSeller(source.getSeller());
        copy.setSellerProfile(source.getSellerProfile());
        copy.setTitle(source.getTitle());
        copy.setDescription(source.getDescription());
        copy.setCategory(source.getCategory());
        copy.setCondition(source.getCondition());
        copy.setUnitPrice(source.getUnitPrice());
        copy.setStockQuantity(0);
        copy.setImageUrl(source.getImageUrl());
        copy.getImageUrls().addAll(source.getImageUrls());
        copy.setVariantGroupId(group);
        copy.setVariantLabel(label);
        ProductListing saved = listings.save(copy);
        stock.recordInitial(saved, user.getEmail());
        return withBranches(saved);
    }

    /** The published variants of a product, for the buyer's size or colour picker. */
    @GetMapping("/{id}/variants")
    @Transactional(readOnly = true)
    public List<VariantOption> variants(@PathVariable UUID id) {
        ProductListing listing = listings.findById(id)
                .filter(l -> l.getStatus() == ProductListing.Status.PUBLISHED)
                .orElseThrow(() -> new IllegalArgumentException("Listing not found."));
        if (listing.getVariantGroupId() == null) return List.of();

        return listings.findByVariantGroupIdOrderByCreatedAtAsc(listing.getVariantGroupId()).stream()
                .filter(l -> l.getStatus() == ProductListing.Status.PUBLISHED)
                .map(l -> new VariantOption(l.getId(), l.getVariantLabel(), l.getUnitPrice(),
                        l.getStockQuantity(), l.getImageUrl(), l.getId().equals(id)))
                .toList();
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public View detail(@PathVariable UUID id) {
        ProductListing listing = listings.findById(id)
                .filter(l -> l.getStatus() == ProductListing.Status.PUBLISHED)
                .orElseThrow(() -> new IllegalArgumentException("Listing not found."));
        return view(listing, null);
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

    /**
     * Replaces the pictures when a list is sent (null leaves them alone). The first picture is also
     * the cover used on cards and lists. Blank and repeated links are dropped.
     */
    private void applyGallery(ProductListing listing, List<String> urls) {
        if (urls == null) return;
        List<String> clean = new java.util.ArrayList<>();
        for (String raw : urls) {
            String url = blankToNull(raw);
            if (url != null && !clean.contains(url)) clean.add(url);
        }
        if (clean.size() > 6) {
            throw new IllegalArgumentException("An item can have up to 6 pictures.");
        }
        listing.getImageUrls().clear();
        listing.getImageUrls().addAll(clean);
        listing.setImageUrl(clean.isEmpty() ? null : clean.get(0));
    }

    /** Every picture, cover first. Items saved before galleries existed show their one picture. */
    private List<String> galleryOf(ProductListing listing) {
        if (!listing.getImageUrls().isEmpty()) return List.copyOf(listing.getImageUrls());
        return listing.getImageUrl() == null ? List.of() : List.of(listing.getImageUrl());
    }

    private String cleanLabel(String raw) {
        if (raw == null) return null;
        String label = raw.trim().replaceAll("\\s+", " ");
        return label.isEmpty() ? null : label;
    }

    private String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private View withBranches(ProductListing listing) {
        return view(listing, stock.breakdown(List.of(listing)).get(listing.getId()));
    }

    private View view(ProductListing listing, List<StockService.BucketView> branches) {
        boolean low = listing.getStatus() == ProductListing.Status.PUBLISHED
                && listing.getStockQuantity() <= lowThreshold;
        SellerProfile seller = listing.getSellerProfile();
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
                low,
                branches,
                seller == null ? null : seller.getId(),
                seller == null ? null : seller.getSlug(),
                seller == null ? null : seller.getDisplayName(),
                seller == null ? null : seller.getSellerType().name(),
                seller != null && seller.getVerificationLevel() > 0,
                listing.getVariantGroupId(),
                listing.getVariantLabel(),
                galleryOf(listing)
        );
    }

    private MovementView movementView(StockMovement m, Map<UUID, String> names) {
        return new MovementView(
                m.getId(),
                m.getProductListing().getId(),
                m.getProductListing().getTitle(),
                m.getBranchId(),
                m.getBranchId() == null ? null : names.get(m.getBranchId()),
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