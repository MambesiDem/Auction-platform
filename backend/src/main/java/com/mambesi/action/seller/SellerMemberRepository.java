package com.mambesi.action.seller;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SellerMemberRepository extends JpaRepository<SellerMember, UUID> {

    @EntityGraph(attributePaths = {"sellerProfile"})
    List<SellerMember> findByUserIdAndStatusOrderByCreatedAtAsc(UUID userId, SellerMember.Status status);

    Optional<SellerMember> findByUserIdAndSellerProfileIdAndStatus(
            UUID userId, UUID sellerProfileId, SellerMember.Status status);

    List<SellerMember> findBySellerProfileIdAndRoleAndStatus(
            UUID sellerProfileId, SellerMember.Role role, SellerMember.Status status);
}