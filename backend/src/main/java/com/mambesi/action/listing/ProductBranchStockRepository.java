package com.mambesi.action.listing;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProductBranchStockRepository extends JpaRepository<ProductBranchStock, UUID> {

    List<ProductBranchStock> findByProductListingId(UUID listingId);

    List<ProductBranchStock> findByProductListingIdIn(Collection<UUID> listingIds);

    Optional<ProductBranchStock> findByProductListingIdAndBranchId(UUID listingId, UUID branchId);

    List<ProductBranchStock> findByBranchIdAndQuantityGreaterThan(UUID branchId, int quantity);

    @Query("select s.branchId, count(s), coalesce(sum(s.quantity), 0) from ProductBranchStock s "
            + "where s.productListing.sellerProfile.id = :profileId and s.quantity > 0 "
            + "group by s.branchId")
    List<Object[]> summarize(@Param("profileId") UUID profileId);
}