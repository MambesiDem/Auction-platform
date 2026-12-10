package com.mambesi.action.order;

import com.mambesi.action.auction.AuctionService;
import com.mambesi.action.common.AfterCommit;
import com.mambesi.action.common.AppTime;
import com.mambesi.action.payment.Payment;
import com.mambesi.action.payment.PaymentRepository;
import com.mambesi.action.payment.PaymentStatus;
import com.mambesi.action.user.User;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;
import java.util.UUID;

/**
 * Lets a buyer walk away from an order they have not paid for.
 * Once money has moved, cancelling is a refund and goes through the payment flow instead.
 */
@Service
public class OrderCancellationService {

    private static final Logger log = LoggerFactory.getLogger(OrderCancellationService.class);

    @PersistenceContext
    private EntityManager entityManager;

    private final PaymentRepository payments;
    private final OrderService orders;
    private final BuyNowReservationService reservations;
    private final AuctionService auctions;

    @Value("${buynow.payment-grace-minutes:5}")
    private int graceMinutes;

    public OrderCancellationService(PaymentRepository payments,
                                    OrderService orders,
                                    BuyNowReservationService reservations,
                                    AuctionService auctions) {
        this.payments = payments;
        this.orders = orders;
        this.reservations = reservations;
        this.auctions = auctions;
    }

    @Transactional
    public OrderStatus cancelUnpaid(UUID orderId, User buyer) {
        // The order row is the shared lock for payments, deliveries and cancellation.
        Order order = entityManager.find(Order.class, orderId, LockModeType.PESSIMISTIC_WRITE);

        if (order == null) {
            throw new IllegalArgumentException("Order not found.");
        }

        entityManager.refresh(order);

        if (!order.getBuyer().getId().equals(buyer.getId())) {
            throw new SecurityException("This order belongs to another buyer.");
        }

        // Pressing the button twice is harmless.
        if (order.getStatus() == OrderStatus.CANCELLED) {
            return OrderStatus.CANCELLED;
        }

        if (order.getStatus() != OrderStatus.AWAITING_PAYMENT) {
            throw new IllegalArgumentException(
                    "This order has already been paid for. Use the cancel before pickup "
                            + "option or report a problem instead.");
        }

        if (BuyNowReservationService.moneyMayHaveMoved(payments, order.getId())) {
            throw new IllegalArgumentException(
                    "A payment has already been made for this order. "
                            + "Use the cancel before pickup option to request a refund.");
        }

        // A checkout that was opened a moment ago may still be confirmed by PayFast.
        Optional<Payment> latest = payments
                .findFirstByOrderIdOrderByCreatedAtDescIdDesc(order.getId());

        if (latest.isPresent()
                && latest.get().getStatus() == PaymentStatus.PENDING
                && AppTime.now().isBefore(latest.get().getCreatedAt().plusMinutes(graceMinutes))) {
            throw new IllegalArgumentException(
                    "Your payment is still being confirmed. Please wait a few minutes and try again.");
        }

        boolean buyNow = order.getAuctionItem() == null && order.getProductListing() != null;
        UUID auctionId = order.getAuctionItem() == null ? null : order.getAuctionItem().getId();

        if (buyNow) {
            reservations.releaseReservedStock(order);
        }

        orders.transitionStatus(
                order.getId(),
                OrderStatus.CANCELLED,
                buyer.getEmail(),
                AuctionService.BUYER_CANCELLED_REASON);

        // An auction win that is dropped goes to the next bidder in line.
        // If this step is missed, the auction scheduler picks it up on its next run.
        if (auctionId != null) {
            AfterCommit.run(() -> {
                try {
                    auctions.expirePaymentAndReassign(auctionId);
                } catch (RuntimeException e) {
                    log.warn("Could not offer auction {} to the next bidder yet", auctionId, e);
                }
            });
        }

        return OrderStatus.CANCELLED;
    }
}
