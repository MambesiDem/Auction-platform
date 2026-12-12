package com.mambesi.action.sale;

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

public interface InPersonSaleRepository extends JpaRepository<InPersonSale, UUID> {

    Optional<InPersonSale> findByRequestKey(String requestKey);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from InPersonSale s where s.id = :id")
    Optional<InPersonSale> findByIdForUpdate(@Param("id") UUID id);

    @Query("select coalesce(max(s.receiptSeq), 0) + 1 from InPersonSale s where s.sellerId = :sellerId")
    int nextReceiptSeq(@Param("sellerId") UUID sellerId);

    @Query(value = "select s from InPersonSale s where s.sellerId = :userId "
            + "or s.sellerProfileId in :profileIds order by s.createdAt desc, s.id desc",
            countQuery = "select count(s) from InPersonSale s where s.sellerId = :userId "
                    + "or s.sellerProfileId in :profileIds")
    Page<InPersonSale> findForSeller(@Param("userId") UUID userId,
                                     @Param("profileIds") Collection<UUID> profileIds,
                                     Pageable pageable);
}
