package com.mambesi.action.seller;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface SellerReviewRepository extends JpaRepository<SellerReview, UUID> {

    boolean existsByOrderId(UUID orderId);

    Page<SellerReview> findBySellerProfileId(UUID sellerProfileId, Pageable pageable);
}