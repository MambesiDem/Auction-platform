package com.mambesi.action.delivery;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface DriverEarningRepository extends JpaRepository<DriverEarning, UUID> {

    boolean existsByDeliveryId(UUID deliveryId);

    @EntityGraph(attributePaths = {"order"})
    List<DriverEarning> findByDriverIdOrderByCreatedAtDesc(UUID driverId);
}