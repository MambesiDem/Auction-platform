package com.mambesi.action.receiving;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.Optional;
import java.util.UUID;

public interface StockReceiptRepository extends JpaRepository<StockReceipt, UUID> {

    Optional<StockReceipt> findByRequestKey(String requestKey);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from StockReceipt r where r.id = :id")
    Optional<StockReceipt> findByIdForUpdate(@Param("id") UUID id);

    @Query("select coalesce(max(r.receiptSeq), 0) + 1 from StockReceipt r where r.sellerId = :sellerId")
    int nextReceiptSeq(@Param("sellerId") UUID sellerId);

    @Query(value = "select r from StockReceipt r where r.sellerId = :userId "
            + "or r.sellerProfileId in :profileIds order by r.createdAt desc, r.id desc",
            countQuery = "select count(r) from StockReceipt r where r.sellerId = :userId "
                    + "or r.sellerProfileId in :profileIds")
    Page<StockReceipt> findForSeller(@Param("userId") UUID userId,
                                     @Param("profileIds") Collection<UUID> profileIds,
                                     Pageable pageable);
}
