package com.mambesi.action.payout;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SellerPayoutDetailsRepository extends JpaRepository<SellerPayoutDetails, UUID> {

    Optional<SellerPayoutDetails> findBySellerProfileId(UUID sellerProfileId);

    @EntityGraph(attributePaths = {"sellerProfile"})
    List<SellerPayoutDetails> findAllByOrderByUpdatedAtDesc();
}
