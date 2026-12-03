package com.mambesi.action.delivery;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

class DeliveryQuoteServiceTest {

    private final DeliveryQuoteService service = new DeliveryQuoteService(null);

    private static void assertMoney(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual),
                "expected " + expected + " but was " + actual);
    }

    private DeliveryQuoteService.Quote quote(String km) {
        return service.priceFor(new BigDecimal(km), "PIN");
    }

    @Test
    void baseCoversTheFirstFiveKm() {
        assertMoney("40.00", quote("0.0").price());
        assertMoney("40.00", quote("4.9").price());
        assertMoney("40.00", quote("5.0").price());
    }

    @Test
    void everyStartedExtraKmCostsFiveRand() {
        assertMoney("45.00", quote("5.1").price());
        assertMoney("45.00", quote("6.0").price());
        assertMoney("50.00", quote("6.1").price());
        assertMoney("75.00", quote("12.0").price());
    }

    @Test
    void platformKeepsTenPercentAndSharesAddUp() {
        DeliveryQuoteService.Quote q = quote("12.0");
        assertMoney("7.50", q.platformAmount());
        assertMoney("67.50", q.driverAmount());
        assertMoney("75.00", q.driverAmount().add(q.platformAmount()));
    }

    @Test
    void fiftyKmIsTheLimit() {
        DeliveryQuoteService.Quote atLimit = quote("50.0");
        assertTrue(atLimit.available());
        assertMoney("265.00", atLimit.price());
        assertMoney("26.50", atLimit.platformAmount());
        assertMoney("238.50", atLimit.driverAmount());

        DeliveryQuoteService.Quote over = quote("50.1");
        assertFalse(over.available());
        assertNull(over.price());
        assertNotNull(over.message());
    }
}