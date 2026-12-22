package com.mambesi.action.driver;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DriverProfileRepository extends JpaRepository<DriverProfile, UUID> {

    Optional<DriverProfile> findByUserEmail(String email);

    boolean existsByUserEmailAndStatus(String email, DriverProfile.Status status);

    List<DriverProfile> findAllByOrderByCreatedAtDesc();

    List<DriverProfile> findByStatusOrderByCreatedAtAsc(DriverProfile.Status status);
}
