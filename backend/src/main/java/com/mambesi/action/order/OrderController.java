package com.mambesi.action.order;

import com.mambesi.action.dispute.CaseService;
import com.mambesi.action.user.User;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.beans.factory.annotation.Autowired;
import com.mambesi.action.seller.SellerAccess;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import java.util.Set;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private final OrderRepository orders;
    private final OrderEventRepository events;
    private final CaseService access;

    @Autowired
    private SellerAccess sellerAccess;

    @Autowired
    private OrderCancellationService cancellation;

    public OrderController(
            OrderRepository orders,
            OrderEventRepository events,
            CaseService access
    ) {
        this.orders = orders;
        this.events = events;
        this.access = access;
    }

    public record View(
            UUID id,
            UUID auctionId,
            String title,
            String description,
            String buyerEmail,
            String sellerEmail,
            String status,
            double agreedPrice,
            double commissionRate,
            LocalDateTime paymentDeadline,
            UUID productListingId,
            String saleFormat,
            Integer quantity,
            BigDecimal unitPrice,
            String dropoffArea,
            com.mambesi.action.location.Addresses.View dropoffAddress,
            String dropoffRecipientName,
            UUID pickupLocationId,
            List<LineView> lines
    ) {}

    /** One item of an order. Older single-item orders show as one line. */
    public record LineView(UUID productListingId, String title, BigDecimal unitPrice,
                           int quantity, String imageUrl) {}


    // Orders this account bought. Sellers who shop see their purchases here, not their sales.
    @Transactional(readOnly = true)
    @GetMapping("/purchases")
    public List<View> purchases(Authentication authentication) {
        User user = (User) authentication.getPrincipal();

        return orders.findByBuyerId(user.getId()).stream()
                .map(order -> view(order, user))
                .toList();
    }

    @Transactional(readOnly = true)
    @GetMapping("/mine")
    public List<View> mine(Authentication authentication) {
        User user = (User) authentication.getPrincipal();

        List<Order> result = switch (user.getRole()) {
            case BUYER -> orders.findByBuyerId(user.getId());
            case SELLER -> {
                Set<UUID> profileIds = sellerAccess.profileIds(user);
                yield profileIds.isEmpty()
                        ? List.<Order>of()
                        : orders.findBySellerProfileIdInOrderByCreatedAtDesc(profileIds);
            }
            case ADMIN -> orders.findAll();
            default -> throw new SecurityException(
                    "Buyer or seller access is required."
            );
        };

        return result.stream()
                .map(o -> view(o, user))
                .toList();
    }

    /** A buyer cancels an order they have not paid for yet. */
    @PutMapping("/{id}/cancel")
    public java.util.Map<String, String> cancel(@PathVariable UUID id, Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        return java.util.Map.of("status", cancellation.cancelUnpaid(id, user).name());
    }

    @Transactional(readOnly = true)
    @GetMapping("/{id}/history")
    public List<OrderEvent> history(
            @PathVariable UUID id,
            Authentication authentication
    ) {
        Order order = orders.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(
                        "Order not found."
                ));

        access.requireOrderParticipant(
                order,
                (User) authentication.getPrincipal()
        );

        return events.findByOrderIdOrderByRecordedAtAsc(id);
    }

//    private View view(Order order) {
//        var auction = order.getAuctionItem();
//        var product = order.getProductListing();
//
//        // An order must identify exactly one source listing.
//        if ((auction == null) == (product == null)) {
//            throw new IllegalStateException(
//                    "Order listing reference requires support review."
//            );
//        }
//
//        User seller = order.getSeller();
//
//        if (seller == null) {
//            throw new IllegalStateException(
//                    "Order seller reference requires support review."
//            );
//        }
//
//        return new View(
//                order.getId(),
//                auction != null ? auction.getId() : null,
//                order.getListingTitle(),
//                order.getListingDescription(),
//                order.getBuyer().getEmail(),
//                seller.getEmail(),
//                order.getStatus().name(),
//                order.getAgreedPrice(),
//                order.getCommissionRate(),
//                order.getPaymentDeadline(),
//                product != null ? product.getId() : null,
//                auction != null ? "AUCTION" : "BUY_NOW",
//                order.getQuantity(),
//                order.getUnitPrice()
//        );
//    }

    private List<LineView> lineViews(Order order, com.mambesi.action.listing.ProductListing product) {
        if (!order.getLines().isEmpty()) {
            return order.getLines().stream()
                    .map(l -> new LineView(l.getProductListing().getId(), l.getTitle(), l.getUnitPrice(),
                            l.getQuantity(), l.getProductListing().getImageUrl()))
                    .toList();
        }
        if (product == null) {
            return List.of();
        }
        return List.of(new LineView(product.getId(), order.getListingTitle(), order.getUnitPrice(),
                order.getQuantity() == null ? 1 : order.getQuantity(), product.getImageUrl()));
    }

    private View view(Order order) {
        return view(order, null);
    }

    private View view(Order order, User viewer) {

        var auction = order.getAuctionItem();
        var product = order.getProductListing();

        // An order must identify exactly one source listing.
        if ((auction == null) == (product == null)) {
            throw new IllegalStateException(
                    "Order listing reference requires support review."
            );
        }

        User seller = order.getSeller();

        if (seller == null) {
            throw new IllegalStateException(
                    "Order seller reference requires support review."
            );
        }

        var drop = order.getDropoffAddress();
        boolean isBuyer = viewer != null && order.getBuyer().getId().equals(viewer.getId());
        boolean isAdmin = viewer != null && viewer.getRole() == com.mambesi.action.user.Role.ADMIN;
        // Sellers see who bought, but only the buyer and an admin see the full address.
        String buyerEmail = isBuyer || isAdmin
                ? order.getBuyer().getEmail()
                : com.mambesi.action.common.Privacy.maskEmail(order.getBuyer().getEmail());

        return new View(
                order.getId(),
                auction != null ? auction.getId() : null,
                order.getListingTitle(),
                order.getListingDescription(),
                buyerEmail,
                seller.getEmail(),
                order.getStatus().name(),
                order.getAgreedPrice(),
                order.getCommissionRate(),
                order.getPaymentDeadline(),
                product != null ? product.getId() : null,
                auction != null ? "AUCTION" : "BUY_NOW",
                order.getQuantity(),
                order.getUnitPrice(),
                drop == null ? null : drop.getSuburb() + ", " + drop.getCity(),
                isBuyer && drop != null ? com.mambesi.action.location.Addresses.view(drop) : null,
                isBuyer ? order.getDropoffRecipientName() : null,
                order.getPickupLocation() != null ? order.getPickupLocation().getId() : null,
                lineViews(order, product)
        );
    }
}