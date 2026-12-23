package com.mambesi.action.delivery;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * The driver's latest position for one active delivery. Only the newest position is kept, never a trail.
 * It is deleted when the delivery is confirmed, and anything not updated for 30 minutes is purged.
 */
@Entity
@Table(name = "driver_locations")
public class DriverLocation {

    @Id
    @Column(name = "delivery_id")
    private UUID deliveryId;

    @Column(nullable = false)
    private double latitude;

    @Column(nullable = false)
    private double longitude;

    private Double accuracy;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public DriverLocation() {}

    public DriverLocation(UUID deliveryId) { this.deliveryId = deliveryId; }

    public UUID getDeliveryId() { return deliveryId; }
    public double getLatitude() { return latitude; }
    public void setLatitude(double v) { latitude = v; }
    public double getLongitude() { return longitude; }
    public void setLongitude(double v) { longitude = v; }
    public Double getAccuracy() { return accuracy; }
    public void setAccuracy(Double v) { accuracy = v; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime v) { updatedAt = v; }
}
