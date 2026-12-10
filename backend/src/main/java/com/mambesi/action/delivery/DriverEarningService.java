package com.mambesi.action.delivery;

import com.mambesi.action.order.Order;
import com.mambesi.action.user.User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class DriverEarningService {

    public record Item(
            UUID id,
            UUID deliveryId,
            UUID orderId,
            String title,
            BigDecimal deliveryPrice,
            BigDecimal driverAmount,
            BigDecimal platformAmount,
            BigDecimal distanceKm,
            String status,
            LocalDateTime createdAt,
            LocalDateTime paidAt
    ) {}

    public record Totals(BigDecimal earned, BigDecimal unpaid, BigDecimal paid, int jobs) {}

    public record Summary(Totals totals, List<Item> items) {}

    private final DriverEarningRepository earnings;

    public DriverEarningService(DriverEarningRepository earnings) {
        this.earnings = earnings;
    }

    /**
     * Called when a delivery is confirmed. Runs inside that transaction.
     * Orders paid before delivery pricing existed have no price, so they earn nothing here.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void record(Delivery delivery, Order order) {
        if (order == null || order.getDeliveryFee() == null
                || order.getDeliveryDriverAmount() == null
                || order.getDeliveryPlatformAmount() == null
                || order.getDeliveryFee().signum() == 0
                || delivery.getDriver() == null) {
            return;
        }

        if (earnings.existsByDeliveryId(delivery.getId())) {
            return;
        }

        earnings.save(new DriverEarning(
                delivery,
                delivery.getDriver(),
                order,
                order.getDeliveryFee(),
                order.getDeliveryDriverAmount(),
                order.getDeliveryPlatformAmount(),
                order.getDeliveryDistanceKm()));
    }

    @Transactional(readOnly = true)
    public Summary summary(User driver) {
        List<DriverEarning> rows = earnings.findByDriverIdOrderByCreatedAtDesc(driver.getId());

        BigDecimal earned = BigDecimal.ZERO;
        BigDecimal paid = BigDecimal.ZERO;

        for (DriverEarning row : rows) {
            earned = earned.add(row.getDriverAmount());
            if (row.getStatus() == DriverEarning.Status.PAID) {
                paid = paid.add(row.getDriverAmount());
            }
        }

        List<Item> items = rows.stream().map(row -> new Item(
                row.getId(),
                row.getDelivery().getId(),
                row.getOrder() == null ? null : row.getOrder().getId(),
                row.getOrder() == null ? null : row.getOrder().getListingTitle(),
                row.getDeliveryPrice(),
                row.getDriverAmount(),
                row.getPlatformAmount(),
                row.getDistanceKm(),
                row.getStatus().name(),
                row.getCreatedAt(),
                row.getPaidAt())).toList();

        return new Summary(new Totals(earned, earned.subtract(paid), paid, rows.size()), items);
    }
}