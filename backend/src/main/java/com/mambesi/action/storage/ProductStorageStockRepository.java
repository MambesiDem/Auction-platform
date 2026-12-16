package com.mambesi.action.storage;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProductStorageStockRepository extends JpaRepository<ProductStorageStock, UUID> {

    Optional<ProductStorageStock> findByProductListingIdAndStorageAreaId(UUID listingId, UUID areaId);

    @Query("select s from ProductStorageStock s join fetch s.productListing "
            + "where s.storageAreaId in :areaIds and s.quantity > 0")
    List<ProductStorageStock> findFilled(@Param("areaIds") Collection<UUID> areaIds);

    @Query("select coalesce(sum(s.quantity), 0) from ProductStorageStock s where s.storageAreaId = :areaId")
    long unitsInArea(@Param("areaId") UUID areaId);

    @Query("select coalesce(sum(s.quantity), 0) from ProductStorageStock s "
            + "where s.storageAreaId in :areaIds")
    long unitsInAreas(@Param("areaIds") Collection<UUID> areaIds);
}
