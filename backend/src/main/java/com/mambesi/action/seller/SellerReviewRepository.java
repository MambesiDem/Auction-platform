package com.mambesi.action.seller;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface SellerReviewRepository extends JpaRepository<SellerReview, UUID> {

    boolean existsByOrderId(UUID orderId);

    Page<SellerReview> findBySellerProfileId(UUID sellerProfileId, Pageable pageable);

    @Query("select r.order.id from SellerReview r where r.buyer.id = :buyerId")
    List<UUID> findReviewedOrderIds(@Param("buyerId") UUID buyerId);
}