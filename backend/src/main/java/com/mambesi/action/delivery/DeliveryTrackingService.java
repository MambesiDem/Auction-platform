package com.mambesi.action.delivery;

import com.mambesi.action.common.AppTime;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Set;
import java.util.UUID;

/**
 * Live driver location for an active delivery.
 * The driver chooses to share; the buyer, the seller and the assigned driver (and admins) can look.
 */
@Service
public class DeliveryTrackingService {

    public static final Set<DeliveryStatus> TRACKED = Set.of(
            DeliveryStatus.ACCEPTED, DeliveryStatus.PICKED_UP, DeliveryStatus.IN_TRANSIT);

    /** A position older than this is not shown as "live". */
    static final Duration STALE_AFTER = Duration.ofMinutes(2);
    /** A position nobody has refreshed for this long is deleted. */
    static final Duration PURGE_AFTER = Duration.ofMinutes(30);
    /** Updates closer together than this are ignored. */
    static final Duration MIN_GAP = Duration.ofSeconds(2);

    public record Location(boolean available, String reason, Double latitude, Double longitude,
                           Double accuracy, LocalDateTime updatedAt, Long ageSeconds, String status) {}

    private final DeliveryRepository deliveries;
    private final DriverLocationRepository locations;
    private final DeliveryService deliveryService;

    public DeliveryTrackingService(DeliveryRepository deliveries,
                                   DriverLocationRepository locations,
                                   DeliveryService deliveryService) {
        this.deliveries = deliveries;
        this.locations = locations;
        this.deliveryService = deliveryService;
    }

    /** The assigned driver sends their position. Returns false when the update was ignored as too frequent. */
    @Transactional
    public boolean share(UUID deliveryId, String driverEmail, double latitude, double longitude, Double accuracy) {
        Delivery delivery = deliveries.findById(deliveryId)
                .orElseThrow(() -> new IllegalArgumentException("Delivery not found."));

        if (delivery.getDriver() == null || !delivery.getDriver().getEmail().equalsIgnoreCase(driverEmail)) {
            throw new SecurityException("Only the driver of this delivery can share its location.");
        }
        if (!TRACKED.contains(delivery.getStatus())) {
            throw new IllegalStateException("This delivery is not active, so its location is not shared.");
        }
        if (Double.isNaN(latitude) || Double.isNaN(longitude)
                || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
            throw new IllegalArgumentException("That is not a valid position.");
        }

        LocalDateTime now = AppTime.now();
        DriverLocation row = locations.findById(deliveryId).orElseGet(() -> new DriverLocation(deliveryId));
        if (row.getUpdatedAt() != null && Duration.between(row.getUpdatedAt(), now).compareTo(MIN_GAP) < 0) {
            return false;
        }
        row.setLatitude(latitude);
        row.setLongitude(longitude);
        row.setAccuracy(accuracy != null && accuracy >= 0 && accuracy < 100_000 ? accuracy : null);
        row.setUpdatedAt(now);
        locations.save(row);
        return true;
    }

    /** What a person with access to this delivery sees. */
    @Transactional(readOnly = true)
    public Location view(UUID deliveryId, String viewerEmail, boolean admin) {
        Delivery delivery = deliveries.findById(deliveryId)
                .orElseThrow(() -> new IllegalArgumentException("Delivery not found."));

        boolean buyer = delivery.getBuyer() != null && delivery.getBuyer().getEmail().equalsIgnoreCase(viewerEmail);
        boolean driver = delivery.getDriver() != null && delivery.getDriver().getEmail().equalsIgnoreCase(viewerEmail);
        if (!admin && !buyer && !driver && !deliveryService.isSellerSide(delivery, viewerEmail)) {
            throw new SecurityException("You cannot see this delivery.");
        }

        String status = delivery.getStatus().name();
        if (!TRACKED.contains(delivery.getStatus())) {
            return unavailable("NOT_ACTIVE", status);
        }
        DriverLocation row = locations.findById(deliveryId).orElse(null);
        if (row == null) {
            return unavailable("NOT_SHARING", status);
        }
        long age = Math.max(0, Duration.between(row.getUpdatedAt(), AppTime.now()).getSeconds());
        if (age > STALE_AFTER.getSeconds()) {
            return new Location(false, "STALE", null, null, null, row.getUpdatedAt(), age, status);
        }
        return new Location(true, null, row.getLatitude(), row.getLongitude(), row.getAccuracy(),
                row.getUpdatedAt(), age, status);
    }

    private static Location unavailable(String reason, String status) {
        return new Location(false, reason, null, null, null, null, null, status);
    }

    /** Called when a delivery ends, so no position outlives the job. */
    @Transactional
    public void clear(UUID deliveryId) {
        if (locations.existsById(deliveryId)) {
            locations.deleteById(deliveryId);
        }
    }

    @Scheduled(fixedDelay = 600_000)
    @Transactional
    public void purgeOld() {
        locations.deleteByUpdatedAtBefore(AppTime.now().minus(PURGE_AFTER));
    }
}
