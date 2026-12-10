package com.mambesi.action.seller;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public interface SellerReportRepository extends JpaRepository<SellerReport, UUID> {

    boolean existsBySellerProfileIdAndReporterIdAndStatus(
            UUID sellerProfileId, UUID reporterId, SellerReport.Status status);

    long countByReporterIdAndCreatedAtAfter(UUID reporterId, LocalDateTime since);

    long countBySellerProfileIdAndStatus(UUID sellerProfileId, SellerReport.Status status);

    List<SellerReport> findByStatusOrderByCreatedAtDesc(SellerReport.Status status, Pageable pageable);

    List<SellerReport> findAllByOrderByCreatedAtDesc(Pageable pageable);
}
