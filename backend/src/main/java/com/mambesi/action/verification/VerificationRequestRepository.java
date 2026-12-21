package com.mambesi.action.verification;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface VerificationRequestRepository extends JpaRepository<VerificationRequest, UUID> {

    Optional<VerificationRequest> findFirstBySellerProfileIdOrderByCreatedAtDesc(UUID sellerProfileId);

    boolean existsBySellerProfileIdAndStatus(UUID sellerProfileId, VerificationRequest.Status status);

    @EntityGraph(attributePaths = {"sellerProfile"})
    List<VerificationRequest> findByStatusOrderByCreatedAtAsc(VerificationRequest.Status status);
}
