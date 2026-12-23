package com.mambesi.action.delivery;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.UUID;

public interface DriverLocationRepository extends JpaRepository<DriverLocation, UUID> {

    void deleteByUpdatedAtBefore(LocalDateTime cutoff);
}
