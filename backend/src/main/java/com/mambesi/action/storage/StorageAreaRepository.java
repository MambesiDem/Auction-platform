package com.mambesi.action.storage;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface StorageAreaRepository extends JpaRepository<StorageArea, UUID> {

    List<StorageArea> findBySellerProfileIdInAndStatusOrderByCreatedAtAsc(
            Collection<UUID> sellerProfileIds, StorageArea.Status status);

    List<StorageArea> findByBranchIdAndStatusOrderByCreatedAtAsc(UUID branchId, StorageArea.Status status);
}
