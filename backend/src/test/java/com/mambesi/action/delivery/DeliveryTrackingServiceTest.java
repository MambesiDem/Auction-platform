package com.mambesi.action.delivery;

import com.mambesi.action.common.AppTime;
import com.mambesi.action.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class DeliveryTrackingServiceTest {

    @Mock DeliveryRepository deliveries;
    @Mock DriverLocationRepository locations;
    @Mock DeliveryService deliveryService;
    @Mock Delivery delivery;

    DeliveryTrackingService service;
    UUID id = UUID.randomUUID();
    User driver = user("driver@example.test");
    User buyer = user("buyer@example.test");

    static User user(String email) {
        User u = new User();
        u.setEmail(email);
        return u;
    }

    @BeforeEach
    void setup() {
        service = new DeliveryTrackingService(deliveries, locations, deliveryService);
        when(deliveries.findById(id)).thenReturn(Optional.of(delivery));
        when(delivery.getDriver()).thenReturn(driver);
        when(delivery.getBuyer()).thenReturn(buyer);
        when(delivery.getStatus()).thenReturn(DeliveryStatus.IN_TRANSIT);
        when(locations.findById(id)).thenReturn(Optional.empty());
    }

    @Test
    void theAssignedDriverCanShareAPosition() {
        assertTrue(service.share(id, "Driver@example.test", -33.9, 18.4, 12.0));
        ArgumentCaptor<DriverLocation> saved = ArgumentCaptor.forClass(DriverLocation.class);
        verify(locations).save(saved.capture());
        assertEquals(-33.9, saved.getValue().getLatitude());
        assertEquals(12.0, saved.getValue().getAccuracy());
    }

    @Test
    void anotherDriverCannotShare() {
        assertThrows(SecurityException.class, () -> service.share(id, "other@example.test", -33.9, 18.4, null));
        verify(locations, never()).save(any());
    }

    @Test
    void positionsAreOnlyAcceptedWhileTheDeliveryIsActive() {
        when(delivery.getStatus()).thenReturn(DeliveryStatus.DELIVERED);
        assertThrows(IllegalStateException.class, () -> service.share(id, driver.getEmail(), -33.9, 18.4, null));
    }

    @Test
    void invalidCoordinatesAreRejected() {
        assertThrows(IllegalArgumentException.class, () -> service.share(id, driver.getEmail(), 95, 18.4, null));
        assertThrows(IllegalArgumentException.class, () -> service.share(id, driver.getEmail(), -33.9, 190, null));
        assertThrows(IllegalArgumentException.class, () -> service.share(id, driver.getEmail(), Double.NaN, 18.4, null));
    }

    @Test
    void updatesCloserThanTwoSecondsAreIgnored() {
        DriverLocation fresh = new DriverLocation(id);
        fresh.setUpdatedAt(AppTime.now());
        when(locations.findById(id)).thenReturn(Optional.of(fresh));
        assertFalse(service.share(id, driver.getEmail(), -33.9, 18.4, null));
        verify(locations, never()).save(any());
    }

    @Test
    void theBuyerSeesAFreshPosition() {
        DriverLocation row = new DriverLocation(id);
        row.setLatitude(-33.9);
        row.setLongitude(18.4);
        row.setUpdatedAt(AppTime.now().minusSeconds(5));
        when(locations.findById(id)).thenReturn(Optional.of(row));

        DeliveryTrackingService.Location view = service.view(id, "buyer@example.test", false);
        assertTrue(view.available());
        assertEquals(-33.9, view.latitude());
    }

    @Test
    void anOldPositionIsNotShownAsLive() {
        DriverLocation row = new DriverLocation(id);
        row.setLatitude(-33.9);
        row.setLongitude(18.4);
        row.setUpdatedAt(AppTime.now().minusMinutes(10));
        when(locations.findById(id)).thenReturn(Optional.of(row));

        DeliveryTrackingService.Location view = service.view(id, "buyer@example.test", false);
        assertFalse(view.available());
        assertEquals("STALE", view.reason());
        assertNull(view.latitude());
    }

    @Test
    void noPositionMeansTheDriverIsNotSharing() {
        DeliveryTrackingService.Location view = service.view(id, "buyer@example.test", false);
        assertFalse(view.available());
        assertEquals("NOT_SHARING", view.reason());
    }

    @Test
    void aStrangerCannotSeeTheLocation() {
        when(deliveryService.isSellerSide(delivery, "stranger@example.test")).thenReturn(false);
        assertThrows(SecurityException.class, () -> service.view(id, "stranger@example.test", false));
    }

    @Test
    void theSellerSideAndAdminsCanSee() {
        when(deliveryService.isSellerSide(delivery, "seller@example.test")).thenReturn(true);
        assertFalse(service.view(id, "seller@example.test", false).available());
        assertFalse(service.view(id, "someone@example.test", true).available());
    }

    @Test
    void nothingIsShownOnceTheDeliveryHasEnded() {
        when(delivery.getStatus()).thenReturn(DeliveryStatus.DELIVERED);
        assertEquals("NOT_ACTIVE", service.view(id, "buyer@example.test", false).reason());
    }
}
