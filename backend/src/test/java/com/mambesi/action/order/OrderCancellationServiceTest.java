package com.mambesi.action.order;

import com.mambesi.action.auction.AuctionItem;
import com.mambesi.action.auction.AuctionService;
import com.mambesi.action.listing.ProductListing;
import com.mambesi.action.payment.Payment;
import com.mambesi.action.payment.PaymentRepository;
import com.mambesi.action.payment.PaymentStatus;
import com.mambesi.action.user.User;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class OrderCancellationServiceTest {

    private final PaymentRepository payments = mock(PaymentRepository.class);
    private final OrderService orders = mock(OrderService.class);
    private final BuyNowReservationService reservations = mock(BuyNowReservationService.class);
    private final AuctionService auctions = mock(AuctionService.class);
    private final EntityManager entityManager = mock(EntityManager.class);

    private OrderCancellationService service;
    private User buyer;
    private Order order;
    private final UUID orderId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new OrderCancellationService(payments, orders, reservations, auctions);
        ReflectionTestUtils.setField(service, "entityManager", entityManager);
        ReflectionTestUtils.setField(service, "graceMinutes", 5);

        buyer = mock(User.class);
        when(buyer.getId()).thenReturn(UUID.randomUUID());
        when(buyer.getEmail()).thenReturn("buyer@example.test");

        order = mock(Order.class);
        when(order.getId()).thenReturn(orderId);
        when(order.getBuyer()).thenReturn(buyer);
        when(order.getStatus()).thenReturn(OrderStatus.AWAITING_PAYMENT);
        when(order.getProductListing()).thenReturn(mock(ProductListing.class));
        when(entityManager.find(Order.class, orderId, LockModeType.PESSIMISTIC_WRITE)).thenReturn(order);
        when(payments.findFirstByOrderIdOrderByCreatedAtDescIdDesc(orderId)).thenReturn(Optional.empty());
    }

    @AfterEach
    void clearTransaction() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
        TransactionSynchronizationManager.setActualTransactionActive(false);
    }

    @Test
    void unpaidBuyNowOrderIsCancelledAndItsStockReleased() {
        assertEquals(OrderStatus.CANCELLED, service.cancelUnpaid(orderId, buyer));

        verify(reservations).releaseReservedStock(order);
        verify(orders).transitionStatus(orderId, OrderStatus.CANCELLED, "buyer@example.test",
                AuctionService.BUYER_CANCELLED_REASON);
    }

    @Test
    void anotherBuyerCannotCancelTheOrder() {
        User stranger = mock(User.class);
        when(stranger.getId()).thenReturn(UUID.randomUUID());

        assertThrows(SecurityException.class, () -> service.cancelUnpaid(orderId, stranger));

        verify(orders, never()).transitionStatus(any(), any(), anyString(), anyString());
        verify(reservations, never()).releaseReservedStock(any());
    }

    @Test
    void anOrderThatIsAlreadyPaidCannotBeCancelledThisWay() {
        when(order.getStatus()).thenReturn(OrderStatus.PREPARATION);

        assertThrows(IllegalArgumentException.class, () -> service.cancelUnpaid(orderId, buyer));

        verify(orders, never()).transitionStatus(any(), any(), anyString(), anyString());
    }

    @Test
    void anOrderWithMoneyAlreadyMovedIsRefusedAndKeepsItsStock() {
        when(payments.existsByOrderIdAndStatusIn(eq(orderId), anyCollection())).thenReturn(true);

        assertThrows(IllegalArgumentException.class, () -> service.cancelUnpaid(orderId, buyer));

        verify(reservations, never()).releaseReservedStock(any());
        verify(orders, never()).transitionStatus(any(), any(), anyString(), anyString());
    }

    @Test
    void aCheckoutOpenedJustNowBlocksCancellation() {
        Payment pending = mock(Payment.class);
        when(pending.getStatus()).thenReturn(PaymentStatus.PENDING);
        when(pending.getCreatedAt()).thenReturn(LocalDateTime.now().minusMinutes(1));
        when(payments.findFirstByOrderIdOrderByCreatedAtDescIdDesc(orderId)).thenReturn(Optional.of(pending));

        assertThrows(IllegalArgumentException.class, () -> service.cancelUnpaid(orderId, buyer));

        verify(reservations, never()).releaseReservedStock(any());
    }

    @Test
    void anOldAbandonedCheckoutDoesNotBlockCancellation() {
        Payment pending = mock(Payment.class);
        when(pending.getStatus()).thenReturn(PaymentStatus.PENDING);
        when(pending.getCreatedAt()).thenReturn(LocalDateTime.now().minusHours(2));
        when(payments.findFirstByOrderIdOrderByCreatedAtDescIdDesc(orderId)).thenReturn(Optional.of(pending));

        assertEquals(OrderStatus.CANCELLED, service.cancelUnpaid(orderId, buyer));
    }

    @Test
    void cancellingTwiceDoesNothingTheSecondTime() {
        when(order.getStatus()).thenReturn(OrderStatus.CANCELLED);

        assertEquals(OrderStatus.CANCELLED, service.cancelUnpaid(orderId, buyer));

        verify(orders, never()).transitionStatus(any(), any(), anyString(), anyString());
        verify(reservations, never()).releaseReservedStock(any());
    }

    @Test
    void droppedAuctionWinGoesToTheNextBidderAfterTheCancellationCommits() {
        UUID auctionId = UUID.randomUUID();
        AuctionItem auction = mock(AuctionItem.class);
        when(auction.getId()).thenReturn(auctionId);
        when(order.getAuctionItem()).thenReturn(auction);
        when(order.getProductListing()).thenReturn(null);

        TransactionSynchronizationManager.initSynchronization();
        TransactionSynchronizationManager.setActualTransactionActive(true);

        service.cancelUnpaid(orderId, buyer);

        verify(reservations, never()).releaseReservedStock(any());
        verify(orders).transitionStatus(orderId, OrderStatus.CANCELLED, "buyer@example.test",
                AuctionService.BUYER_CANCELLED_REASON);
        verify(auctions, never()).expirePaymentAndReassign(auctionId);

        TransactionSynchronizationManager.getSynchronizations()
                .forEach(TransactionSynchronization::afterCommit);

        verify(auctions).expirePaymentAndReassign(auctionId);
    }
}
