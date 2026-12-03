package com.mambesi.action.delivery;

import com.mambesi.action.common.AppTime;
import com.mambesi.action.order.Order;
import com.mambesi.action.user.User;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

/** What a driver earned for one completed delivery, and what the platform kept. Never edited. */
@Entity
@Table(name = "driver_earnings")
public class DriverEarning {

    public enum Status { EARNED, PAID }

    @Id
    @GeneratedValue
    private UUID id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "delivery_id", nullable = false, unique = true, updatable = false)
    private Delivery delivery;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "driver_id", nullable = false, updatable = false)
    private User driver;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "order_id", updatable = false)
    private Order order;

    @Column(nullable = false, precision = 19, scale = 2, updatable = false)
    private BigDecimal deliveryPrice;

    @Column(nullable = false, precision = 19, scale = 2, updatable = false)
    private BigDecimal driverAmount;

    @Column(nullable = false, precision = 19, scale = 2, updatable = false)
    private BigDecimal platformAmount;

    @Column(precision = 6, scale = 1, updatable = false)
    private BigDecimal distanceKm;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status = Status.EARNED;

    @Column(length = 300)
    private String payoutReference;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    private LocalDateTime paidAt;

    protected DriverEarning() {}

    public DriverEarning(Delivery delivery, User driver, Order order, BigDecimal deliveryPrice,
                         BigDecimal driverAmount, BigDecimal platformAmount, BigDecimal distanceKm) {
        this.delivery = delivery;
        this.driver = driver;
        this.order = order;
        this.deliveryPrice = deliveryPrice;
        this.driverAmount = driverAmount;
        this.platformAmount = platformAmount;
        this.distanceKm = distanceKm;
    }

    @PrePersist
    protected void onCreate() {
        createdAt = AppTime.now();
    }

    public UUID getId() { return id; }
    public Delivery getDelivery() { return delivery; }
    public User getDriver() { return driver; }
    public Order getOrder() { return order; }
    public BigDecimal getDeliveryPrice() { return deliveryPrice; }
    public BigDecimal getDriverAmount() { return driverAmount; }
    public BigDecimal getPlatformAmount() { return platformAmount; }
    public BigDecimal getDistanceKm() { return distanceKm; }
    public Status getStatus() { return status; }
    public String getPayoutReference() { return payoutReference; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getPaidAt() { return paidAt; }
}