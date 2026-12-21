package com.mambesi.action.cart;

import com.mambesi.action.delivery.DeliveryQuoteService;
import com.mambesi.action.listing.ProductListing;
import com.mambesi.action.listing.ProductListingRepository;
import com.mambesi.action.location.UserAddressRepository;
import com.mambesi.action.order.Order;
import com.mambesi.action.order.OrderService;
import com.mambesi.action.seller.SellerAccess;
import com.mambesi.action.seller.SellerProfile;
import com.mambesi.action.user.User;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * The cart lives in the buyer's browser and holds nothing back. These calls read the current
 * price and stock of what is in it, work out delivery per store, and turn one store's items
 * into a single order.
 */
@RestController
@RequestMapping("/api/cart")
public class CartController {

    private final ProductListingRepository listings;
    private final OrderService orders;
    private final SellerAccess sellerAccess;
    private final UserAddressRepository userAddresses;
    private final DeliveryQuoteService quotes;

    public CartController(ProductListingRepository listings, OrderService orders, SellerAccess sellerAccess,
                          UserAddressRepository userAddresses, DeliveryQuoteService quotes) {
        this.listings = listings;
        this.orders = orders;
        this.sellerAccess = sellerAccess;
        this.userAddresses = userAddresses;
        this.quotes = quotes;
    }

    public record LookupRequest(@NotEmpty @Size(max = 100) List<UUID> ids) {}

    /** What a cart line needs to show. A missing or unpublished item comes back as not available. */
    public record ItemView(
            UUID id,
            String title,
            String imageUrl,
            String variantLabel,
            BigDecimal unitPrice,
            int stockQuantity,
            boolean available,
            UUID sellerProfileId,
            String sellerSlug,
            String sellerName,
            boolean sellerVerified
    ) {}

    @PostMapping("/lookup")
    @Transactional(readOnly = true)
    public List<ItemView> lookup(@Valid @RequestBody LookupRequest request) {
        Set<UUID> ids = new LinkedHashSet<>(request.ids());
        Map<UUID, ProductListing> found = new LinkedHashMap<>();
        for (ProductListing listing : listings.findAllById(ids)) {
            found.put(listing.getId(), listing);
        }

        List<ItemView> result = new ArrayList<>();
        for (UUID id : ids) {
            ProductListing l = found.get(id);
            if (l == null) {
                result.add(new ItemView(id, "No longer available", null, null, BigDecimal.ZERO, 0, false,
                        null, null, null, false));
                continue;
            }
            SellerProfile s = l.getSellerProfile();
            boolean available = l.getStatus() == ProductListing.Status.PUBLISHED
                    && l.getStockQuantity() > 0 && s != null;
            result.add(new ItemView(l.getId(), l.getTitle(), l.getImageUrl(), l.getVariantLabel(),
                    l.getUnitPrice(), l.getStockQuantity(), available,
                    s == null ? null : s.getId(), s == null ? null : s.getSlug(),
                    s == null ? null : s.getDisplayName(),
                    s != null && s.getVerificationLevel() > 0));
        }
        return result;
    }

    public record EstimateRequest(@NotNull UUID userAddressId,
                                  @NotEmpty @Size(max = 50) List<UUID> sellerProfileIds) {}

    public record Estimate(UUID sellerProfileId, boolean available, String message, BigDecimal price) {}

    /** One delivery price per store, for the address the buyer picked. */
    @PostMapping("/delivery-estimate")
    @Transactional(readOnly = true)
    public List<Estimate> deliveryEstimate(@Valid @RequestBody EstimateRequest request,
                                           Authentication authentication) {
        User buyer = (User) authentication.getPrincipal();
        var address = userAddresses.findByIdAndUserId(request.userAddressId(), buyer.getId())
                .orElseThrow(() -> new IllegalArgumentException("Address not found."));

        // The store comes from a listing of that store, so no separate store lookup is needed.
        Map<UUID, SellerProfile> stores = new LinkedHashMap<>();
        for (UUID profileId : new LinkedHashSet<>(request.sellerProfileIds())) {
            listings.findFirstBySellerProfileId(profileId)
                    .map(ProductListing::getSellerProfile)
                    .ifPresent(profile -> stores.put(profileId, profile));
        }

        List<Estimate> result = new ArrayList<>();
        for (UUID profileId : new LinkedHashSet<>(request.sellerProfileIds())) {
            SellerProfile store = stores.get(profileId);
            if (store == null) {
                result.add(new Estimate(profileId, false, "This store could not be found.", null));
                continue;
            }
            DeliveryQuoteService.Quote q = quotes.estimate(address, store);
            result.add(new Estimate(profileId, q.available(), q.message(), q.price()));
        }
        return result;
    }

    public record Line(@NotNull UUID listingId, @NotNull @Min(1) @Max(1000) Integer quantity) {}

    public record CheckoutRequest(@NotEmpty @Size(max = 25) List<@Valid Line> items) {}

    public record CheckoutResponse(UUID orderId, double total, LocalDateTime paymentDeadline) {}

    /**
     * Reserves one store's items together and makes one order. The buyer then picks the address
     * and pays from My Orders, the same as for a single Buy Now item.
     */
    @PostMapping("/checkout")
    @Transactional
    public CheckoutResponse checkout(@Valid @RequestBody CheckoutRequest request, Authentication authentication) {
        User buyer = (User) authentication.getPrincipal();

        // Merge repeats, then lock in a fixed order so two checkouts never wait on each other.
        Map<UUID, Integer> wanted = new LinkedHashMap<>();
        for (Line line : request.items()) {
            wanted.merge(line.listingId(), line.quantity(), Integer::sum);
        }

        List<UUID> ids = new ArrayList<>(wanted.keySet());
        ids.sort(Comparator.naturalOrder());

        Map<UUID, ProductListing> locked = new LinkedHashMap<>();
        for (UUID id : ids) {
            ProductListing listing = listings.findByIdForUpdate(id)
                    .orElseThrow(() -> new IllegalArgumentException("An item in your cart no longer exists."));

            boolean own = listing.getSellerProfile() != null
                    ? sellerAccess.isMember(buyer, listing.getSellerProfile().getId())
                    : listing.getSeller().getId().equals(buyer.getId());
            if (own) {
                throw new IllegalArgumentException("You cannot buy your own listing.");
            }
            locked.put(id, listing);
        }

        // The order keeps the cart's order of items.
        List<OrderService.CartLine> lines = new ArrayList<>();
        for (Map.Entry<UUID, Integer> entry : wanted.entrySet()) {
            lines.add(new OrderService.CartLine(locked.get(entry.getKey()), entry.getValue()));
        }

        Order order = orders.createOrderForCart(lines, buyer);
        return new CheckoutResponse(order.getId(), order.getAgreedPrice(), order.getPaymentDeadline());
    }
}
