package com.mambesi.action.delivery;

import com.mambesi.action.delivery.dto.DeliveryResponse;
import com.mambesi.action.location.*;
import com.mambesi.action.order.Order;
import com.mambesi.action.order.OrderRepository;
import com.mambesi.action.order.OrderStatus;
import com.mambesi.action.user.User;
import com.mambesi.action.payment.PaymentRepository;
import com.mambesi.action.payment.PaymentStatus;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/** Keeps the pickup and drop-off addresses of orders and deliveries. */
@Service
public class DeliveryAddressService {

    private final OrderRepository orders;
    private final UserAddressRepository userAddresses;
    private final StoreLocationRepository locations;

    @Autowired
    private PaymentRepository payments;

    @Value("${delivery.require-dropoff-address:false}")
    private boolean requireDropoff;

    @Value("${delivery.require-pickup-location:false}")
    private boolean requirePickup;

    public DeliveryAddressService(OrderRepository orders,
                                  UserAddressRepository userAddresses,
                                  StoreLocationRepository locations) {
        this.orders = orders;
        this.userAddresses = userAddresses;
        this.locations = locations;
    }

    @Transactional(readOnly = true)
    public Order order(UUID orderId) {
        return orders.findById(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Order not found."));
    }

    /** The buyer attaches one of their saved addresses. The order keeps a copy. */
    @Transactional
    public Addresses.View setDropoff(User buyer, UUID orderId, UUID userAddressId) {
        Order order = order(orderId);

        if (order.getBuyer() == null || !order.getBuyer().getId().equals(buyer.getId())) {
            throw new AccessDeniedException("This is not your order.");
        }
        requireEditable(order);
        requireQuoteNotLocked(order);

        UserAddress saved = userAddresses.findByIdAndUserId(userAddressId, buyer.getId())
                .orElseThrow(() -> new IllegalArgumentException("Address not found."));

        order.setDropoffAddress(saved.getAddress().copy());
        order.setDropoffRecipientName(saved.getRecipientName());
        order.setDropoffPhone(saved.getPhone());
        // The old price belonged to the old address. A new one is fixed when payment starts.
        order.clearDeliveryQuote();
        orders.save(order);

        return Addresses.view(order.getDropoffAddress());
    }

    /** The seller picks which store location the goods are collected from. */
    @Transactional
    public void setPickup(UUID orderId, UUID locationId) {
        Order order = order(orderId);
        requireEditable(order);

        if (order.getSellerProfile() == null) {
            throw new IllegalArgumentException("This order has no seller profile with store locations.");
        }

        StoreLocation location = locations
                .findByIdAndSellerProfileId(locationId, order.getSellerProfile().getId())
                .orElseThrow(() -> new IllegalArgumentException("Store location not found."));

        if (location.getStatus() != StoreLocation.Status.ACTIVE || !location.isCollectionAvailable()) {
            throw new IllegalArgumentException("Collection is not available at this location.");
        }

        order.setPickupLocation(location);
        orders.save(order);
    }

    /** Called when collection is booked. Runs inside the booking transaction. */
    public void snapshot(Delivery delivery, Order order) {
        if (order.getDropoffAddress() != null) {
            delivery.setDropoffAddress(order.getDropoffAddress().copy());
            delivery.setDropoffRecipientName(order.getDropoffRecipientName());
            delivery.setDropoffPhone(order.getDropoffPhone());
        } else if (requireDropoff) {
            throw new IllegalArgumentException(
                    "The buyer has not chosen a delivery address yet.");
        }

        StoreLocation pickup = resolvePickup(order);

        if (pickup != null) {
            delivery.setPickupAddress(pickup.getAddress().copy());
            delivery.setPickupLocationName(pickup.getName());
            delivery.setPickupPhone(pickup.getPhone());
        } else if (requirePickup) {
            throw new IllegalArgumentException(
                    "Choose a store location to collect from.");
        }
    }

    // For now every collection starts from the main branch (the default location).
    // When drivers are assigned automatically, this is where the fulfilling branch
    // will be chosen. Any location picked earlier on the order is ignored.
    public StoreLocation resolvePickup(Order order) {
        if (order.getSellerProfile() == null) {
            return null;
        }
        return locations
                .findBySellerProfileIdAndStatusOrderByDefaultLocationDescCreatedAtAsc(
                        order.getSellerProfile().getId(), StoreLocation.Status.ACTIVE)
                .stream()
                .filter(StoreLocation::isCollectionAvailable)
                .findFirst()
                .orElse(null);
    }

    /** Area always. Full address and contact only for people who need it. */
    public void decorate(DeliveryResponse r, Delivery d, boolean fullPickup, boolean fullDropoff) {
        r.setPickupArea(area(d.getPickupAddress()));
        r.setDropoffArea(area(d.getDropoffAddress()));

        if (d.getPickupAddress() != null) {
            r.setPickupApproxLat(approx(d.getPickupAddress().getLatitude()));
            r.setPickupApproxLng(approx(d.getPickupAddress().getLongitude()));
        }
        if (d.getDropoffAddress() != null) {
            r.setDropoffApproxLat(approx(d.getDropoffAddress().getLatitude()));
            r.setDropoffApproxLng(approx(d.getDropoffAddress().getLongitude()));
        }

        if (fullPickup && d.getPickupAddress() != null) {
            r.setPickupAddress(Addresses.view(d.getPickupAddress()));
            r.setPickupLocationName(d.getPickupLocationName());
            r.setPickupPhone(d.getPickupPhone());
        }
        if (fullDropoff && d.getDropoffAddress() != null) {
            r.setDropoffAddress(Addresses.view(d.getDropoffAddress()));
            r.setDropoffRecipientName(d.getDropoffRecipientName());
            r.setDropoffPhone(d.getDropoffPhone());
        }
    }

    /** Two decimal places is roughly one kilometre. */
    private static java.math.BigDecimal approx(java.math.BigDecimal value) {
        return value == null ? null : value.setScale(2, java.math.RoundingMode.HALF_UP);
    }

    private static String area(Address a) {
        return a == null ? null : a.getSuburb() + ", " + a.getCity();
    }

    /** The delivery price is fixed once payment has started, so the address cannot move under it. */
    private void requireQuoteNotLocked(Order order) {
        if (order.getDeliveryFee() == null) {
            return;
        }

        boolean locked = order.getStatus() != OrderStatus.AWAITING_PAYMENT
                || payments.findFirstByOrderIdOrderByCreatedAtDescIdDesc(order.getId())
                .map(payment -> payment.getStatus() == PaymentStatus.PENDING)
                .orElse(false);

        if (locked) {
            throw new IllegalStateException(
                    "Your delivery price is fixed once payment has started, so the address can no longer be changed.");
        }
    }

    private static void requireEditable(Order order) {
        if (order.getStatus() != OrderStatus.AWAITING_PAYMENT
                && order.getStatus() != OrderStatus.PREPARATION) {
            throw new IllegalStateException(
                    "Addresses can only be changed before collection is booked.");
        }
    }
}