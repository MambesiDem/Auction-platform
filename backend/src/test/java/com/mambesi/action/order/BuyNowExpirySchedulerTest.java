package com.mambesi.action.order;

import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class BuyNowExpirySchedulerTest {

    @Test
    void everyExpiredOrderIsHandledEvenWhenOneFails() {
        OrderRepository orders = mock(OrderRepository.class);
        BuyNowReservationService reservations = mock(BuyNowReservationService.class);
        UUID first = UUID.randomUUID();
        UUID second = UUID.randomUUID();

        when(orders.findExpiredBuyNowOrderIds(eq(OrderStatus.AWAITING_PAYMENT), any(LocalDateTime.class)))
                .thenReturn(List.of(first, second));
        doThrow(new IllegalStateException("boom")).when(reservations).expireIfUnpaid(first);

        new BuyNowExpiryScheduler(orders, reservations).releaseExpiredReservations();

        verify(reservations).expireIfUnpaid(first);
        verify(reservations).expireIfUnpaid(second);
    }
}
