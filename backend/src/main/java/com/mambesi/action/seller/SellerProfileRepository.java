package com.mambesi.action.seller;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface SellerProfileRepository extends JpaRepository<SellerProfile, UUID> {

    boolean existsBySlug(String slug);

    Optional<SellerProfile> findBySlugAndStatus(String slug, SellerProfile.Status status);
}