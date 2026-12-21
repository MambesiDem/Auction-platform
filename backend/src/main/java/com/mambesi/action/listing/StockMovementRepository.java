package com.mambesi.action.listing;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface StockMovementRepository extends JpaRepository<StockMovement, UUID> {

    @Query(value = "select m from StockMovement m join fetch m.productListing l "
            + "where l.sellerProfile.id in :ids order by m.createdAt desc, m.id desc",
            countQuery = "select count(m) from StockMovement m "
                    + "where m.productListing.sellerProfile.id in :ids")
    Page<StockMovement> findForProfiles(@Param("ids") Collection<UUID> ids, Pageable pageable);

    @Query(value = "select m from StockMovement m join fetch m.productListing l "
            + "where l.id = :listingId order by m.createdAt desc, m.id desc",
            countQuery = "select count(m) from StockMovement m "
                    + "where m.productListing.id = :listingId")
    Page<StockMovement> findForListing(@Param("listingId") UUID listingId, Pageable pageable);

    List<StockMovement> findByOrderIdAndReason(UUID orderId, StockMovement.Reason reason);

    List<StockMovement> findByReceiptIdAndReason(UUID receiptId, StockMovement.Reason reason);

    List<StockMovement> findBySaleIdAndReason(UUID saleId, StockMovement.Reason reason);
}