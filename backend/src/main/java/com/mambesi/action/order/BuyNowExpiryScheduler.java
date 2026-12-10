package com.mambesi.action.order;

import com.mambesi.action.common.AppTime;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * Releases Buy Now reservations that were never paid. Without this, a buyer who reserves
 * and walks away would keep the stock locked and the order open forever.
 * Each order is handled in its own transaction, so one failure does not stop the rest.
 */
@Component
public class BuyNowExpiryScheduler {

    private static final Logger log = LoggerFactory.getLogger(BuyNowExpiryScheduler.class);

    private final OrderRepository orders;
    private final BuyNowReservationService reservations;

    public BuyNowExpiryScheduler(OrderRepository orders, BuyNowReservationService reservations) {
        this.orders = orders;
        this.reservations = reservations;
    }

    @Scheduled(fixedDelay = 60_000)
    public void releaseExpiredReservations() {
        for (UUID id : orders.findExpiredBuyNowOrderIds(OrderStatus.AWAITING_PAYMENT, AppTime.now())) {
            try {
                reservations.expireIfUnpaid(id);
            } catch (RuntimeException e) {
                log.error("Could not expire Buy Now order {}", id, e);
            }
        }
    }
}
