package com.mambesi.action.seller;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SellerFollowRepository extends JpaRepository<SellerFollow, UUID> {

    Optional<SellerFollow> findBySellerProfileIdAndUserId(UUID sellerProfileId, UUID userId);

    boolean existsBySellerProfileIdAndUserId(UUID sellerProfileId, UUID userId);

    long countBySellerProfileId(UUID sellerProfileId);

    List<SellerFollow> findByUserIdOrderByCreatedAtDesc(UUID userId);
}
