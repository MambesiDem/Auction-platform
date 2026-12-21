package com.mambesi.action.delivery;

import com.mambesi.action.location.Address;
import com.mambesi.action.location.StoreLocation;
import com.mambesi.action.order.Order;
import com.mambesi.action.user.User;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.UUID;

/**
 * Works out what a delivery costs and how the price is shared.
 *
 * The distance step is deliberately simple until maps are added: a straight line when
 * both addresses have a pin, otherwise an estimate from the address text. When maps
 * arrive, only {@link #distance} changes.
 */
@Service
public class DeliveryQuoteService {

    public record Quote(
            boolean available,
            String message,
            BigDecimal price,
            BigDecimal driverAmount,
            BigDecimal platformAmount,
            BigDecimal distanceKm,
            String source
    ) {
        static Quote unavailable(String message) {
            return new Quote(false, message, null, null, null, null, null);
        }
    }

    private record Distance(BigDecimal km, String source) {}

    // Defaults match the rules agreed for ConnSB. All can be overridden in application.properties.
    @Value("${delivery.base-price:40}")
    private BigDecimal basePrice = new BigDecimal("40");

    @Value("${delivery.base-km:5}")
    private BigDecimal baseKm = new BigDecimal("5");

    @Value("${delivery.per-km-price:5}")
    private BigDecimal perKmPrice = new BigDecimal("5");

    @Value("${delivery.max-km:50}")
    private BigDecimal maxKm = new BigDecimal("50");

    @Value("${delivery.platform-percent:10}")
    private BigDecimal platformPercent = new BigDecimal("10");

    // 1.0 means a straight line. Raise it later to allow for winding roads.
    @Value("${delivery.road-factor:1.0}")
    private double roadFactor = 1.0;

    @Value("${delivery.estimate-same-suburb-km:3}")
    private BigDecimal estimateSameSuburb = new BigDecimal("3");

    @Value("${delivery.estimate-same-city-km:10}")
    private BigDecimal estimateSameCity = new BigDecimal("10");

    @Value("${delivery.estimate-other-km:30}")
    private BigDecimal estimateOther = new BigDecimal("30");

    // Used when the seller has no pickup location saved yet.
    @Value("${delivery.estimate-no-pickup-km:10}")
    private BigDecimal estimateNoPickup = new BigDecimal("10");

    // Keep this true. When false, an order with no delivery address is not charged for delivery,
    // which only the older automated tests rely on.
    @Value("${delivery.require-address-for-payment:true}")
    private boolean requireAddressForPayment = true;

    // For testing only. When set, every delivery uses this distance. Leave empty in production.
    @Value("${delivery.distance-override-km:}")
    private String distanceOverride = "";

    private final DeliveryAddressService addresses;

    public DeliveryQuoteService(DeliveryAddressService addresses) {
        this.addresses = addresses;
    }

    /** What the buyer sees before paying. Nothing is saved. */
    @Transactional(readOnly = true)
    public Quote quoteForBuyer(User buyer, UUID orderId) {
        Order order = addresses.order(orderId);

        if (order.getBuyer() == null || !order.getBuyer().getId().equals(buyer.getId())) {
            throw new AccessDeniedException("This is not your order.");
        }

        return quote(order);
    }

    /** Works out the price from the order's addresses. Nothing is saved. */
    public Quote quote(Order order) {
        Address dropoff = order.getDropoffAddress();

        if (dropoff == null) {
            if (!requireAddressForPayment) {
                BigDecimal none = BigDecimal.ZERO.setScale(2);
                return new Quote(true, null, none, none, none, BigDecimal.ZERO.setScale(1), "NONE");
            }
            return Quote.unavailable("Choose a delivery address before paying.");
        }

        StoreLocation pickupLocation = addresses.resolvePickup(order);
        Address pickup = pickupLocation == null ? null : pickupLocation.getAddress();

        Distance distance = distance(pickup, dropoff);
        return priceFor(distance.km(), distance.source());
    }

    /**
     * What delivery from one store to one of the buyer's saved addresses would cost. Used in the cart,
     * before any order exists. Nothing is saved. It is the same price the order will be quoted.
     */
    @Transactional(readOnly = true)
    public Quote estimate(com.mambesi.action.location.UserAddress to,
                          com.mambesi.action.seller.SellerProfile store) {
        Order draft = new Order();
        draft.setSellerProfile(store);
        draft.setDropoffAddress(to.getAddress());
        return quote(draft);
    }

    /** Fixes the price on the order. Called when a payment attempt starts. */
    public Quote lock(Order order) {
        Quote quote = quote(order);

        if (!quote.available()) {
            throw new IllegalArgumentException(quote.message());
        }

        // No delivery charge (no address, switch off): nothing to lock, so leave the order untouched.
        if ("NONE".equals(quote.source())) {
            return quote;
        }

        order.lockDeliveryQuote(quote.price(), quote.driverAmount(),
                quote.platformAmount(), quote.distanceKm(), quote.source());

        return quote;
    }

    /**
     * The price rules. R40 covers the first 5 km, then R5 for every extra km (rounded up).
     * The platform keeps a percentage. Rounding favours the platform, and the two shares
     * always add up to the price exactly.
     */
    Quote priceFor(BigDecimal km, String source) {
        if (km.compareTo(maxKm) > 0) {
            return Quote.unavailable("Delivery is only available within "
                    + maxKm.stripTrailingZeros().toPlainString() + " km.");
        }

        BigDecimal over = km.subtract(baseKm);
        BigDecimal extraKm = over.signum() <= 0
                ? BigDecimal.ZERO
                : over.setScale(0, RoundingMode.CEILING);

        BigDecimal price = basePrice
                .add(extraKm.multiply(perKmPrice))
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal platform = price
                .multiply(platformPercent)
                .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);

        BigDecimal driver = price.subtract(platform);

        return new Quote(true, null, price, driver, platform, km, source);
    }

    private Distance distance(Address pickup, Address dropoff) {
        if (distanceOverride != null && !distanceOverride.isBlank()) {
            try {
                return new Distance(round1(new BigDecimal(distanceOverride.trim())), "OVERRIDE");
            } catch (NumberFormatException e) {
                throw new IllegalStateException(
                        "delivery.distance-override-km is not a number: " + distanceOverride);
            }
        }

        if (pickup == null) {
            return new Distance(round1(estimateNoPickup), "ESTIMATED");
        }

        if (hasPin(pickup) && hasPin(dropoff)) {
            double straight = haversineKm(
                    pickup.getLatitude().doubleValue(), pickup.getLongitude().doubleValue(),
                    dropoff.getLatitude().doubleValue(), dropoff.getLongitude().doubleValue());

            return new Distance(round1(BigDecimal.valueOf(straight * roadFactor)), "PIN");
        }

        // No pins yet: estimate from the address text.
        if (!same(pickup.getProvince(), dropoff.getProvince())) {
            return new Distance(maxKm.add(BigDecimal.ONE), "ESTIMATED");
        }
        if (!same(pickup.getCity(), dropoff.getCity())) {
            return new Distance(round1(estimateOther), "ESTIMATED");
        }
        if (!same(pickup.getSuburb(), dropoff.getSuburb())) {
            return new Distance(round1(estimateSameCity), "ESTIMATED");
        }
        return new Distance(round1(estimateSameSuburb), "ESTIMATED");
    }

    private static boolean hasPin(Address a) {
        return a.getLatitude() != null && a.getLongitude() != null;
    }

    private static boolean same(String a, String b) {
        return a != null && b != null && a.trim().equalsIgnoreCase(b.trim());
    }

    private static BigDecimal round1(BigDecimal value) {
        return value.setScale(1, RoundingMode.HALF_UP);
    }

    private static double haversineKm(double lat1, double lon1, double lat2, double lon2) {
        double r = 6371.0088;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return 2 * r * Math.asin(Math.min(1.0, Math.sqrt(a)));
    }
}