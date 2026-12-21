package com.mambesi.action.listing;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

import java.util.Collection;
import java.util.Optional;
import java.util.UUID;

public interface ProductListingRepository
        extends JpaRepository<ProductListing, UUID> {

    Page<ProductListing> findBySellerId(UUID sellerId, Pageable pageable);

    Page<ProductListing> findBySellerProfileIdIn(Collection<UUID> profileIds, Pageable pageable);

    Page<ProductListing> findByStatus(ProductListing.Status status, Pageable pageable);

    Page<ProductListing> findByStatusAndSellerProfileSlug(
            ProductListing.Status status, String slug, Pageable pageable);

    // Row lock so two buyers cannot take the same last item at the same time.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from ProductListing p where p.id = :id")
    Optional<ProductListing> findByIdForUpdate(@Param("id") UUID id);

    Optional<ProductListing> findFirstBySellerProfileId(UUID sellerProfileId);

    Page<ProductListing> findBySellerProfileIdInAndStatus(
            Collection<UUID> profileIds, ProductListing.Status status, Pageable pageable);

    long countBySellerProfileIdInAndStatus(
            Collection<UUID> profileIds, ProductListing.Status status);

    @Query(value = "select p from ProductListing p where p.sellerProfile.id in :ids "
            + "and p.status = :status and p.stockQuantity <= :threshold",
            countQuery = "select count(p) from ProductListing p where p.sellerProfile.id in :ids "
                    + "and p.status = :status and p.stockQuantity <= :threshold")
    Page<ProductListing> findLowStock(@Param("ids") Collection<UUID> ids,
                                      @Param("status") ProductListing.Status status,
                                      @Param("threshold") int threshold,
                                      Pageable pageable);

    @Query("select count(p) from ProductListing p where p.sellerProfile.id in :ids "
            + "and p.status = :status and p.stockQuantity <= :threshold")
    long countLowStock(@Param("ids") Collection<UUID> ids,
                       @Param("status") ProductListing.Status status,
                       @Param("threshold") int threshold);

    @Query("select p.id from ProductListing p where p.sellerProfile.id = :profileId")
    List<UUID> findIdsBySellerProfileId(@Param("profileId") UUID profileId);

    List<ProductListing> findByVariantGroupIdOrderByCreatedAtAsc(UUID variantGroupId);

    /** Published products for browsing. Variants of one product show once, as the oldest published one. */
    @Query(value = "select p from ProductListing p where p.status = :status and (p.variantGroupId is null "
            + "or p.createdAt = (select min(q.createdAt) from ProductListing q "
            + "where q.variantGroupId = p.variantGroupId and q.status = :status))",
            countQuery = "select count(p) from ProductListing p where p.status = :status and (p.variantGroupId is null "
                    + "or p.createdAt = (select min(q.createdAt) from ProductListing q "
                    + "where q.variantGroupId = p.variantGroupId and q.status = :status))")
    Page<ProductListing> browse(@Param("status") ProductListing.Status status, Pageable pageable);

    @Query(value = "select p from ProductListing p where p.status = :status and p.sellerProfile.slug = :slug "
            + "and (p.variantGroupId is null "
            + "or p.createdAt = (select min(q.createdAt) from ProductListing q "
            + "where q.variantGroupId = p.variantGroupId and q.status = :status))",
            countQuery = "select count(p) from ProductListing p where p.status = :status "
                    + "and p.sellerProfile.slug = :slug and (p.variantGroupId is null "
                    + "or p.createdAt = (select min(q.createdAt) from ProductListing q "
                    + "where q.variantGroupId = p.variantGroupId and q.status = :status))")
    Page<ProductListing> browseSeller(@Param("status") ProductListing.Status status,
                                      @Param("slug") String slug, Pageable pageable);

    /** A seller's own products matching a search in title, description, category or variant name. */
    @Query(value = "select p from ProductListing p where p.sellerProfile.id in :ids "
            + "and p.status in :statuses and p.stockQuantity <= :maxStock and ("
            + "lower(p.title) like :pattern or lower(p.description) like :pattern "
            + "or lower(p.category) like :pattern or lower(coalesce(p.variantLabel, '')) like :pattern)",
            countQuery = "select count(p) from ProductListing p where p.sellerProfile.id in :ids "
                    + "and p.status in :statuses and p.stockQuantity <= :maxStock and ("
                    + "lower(p.title) like :pattern or lower(p.description) like :pattern "
                    + "or lower(p.category) like :pattern or lower(coalesce(p.variantLabel, '')) like :pattern)")
    Page<ProductListing> searchMine(@Param("ids") Collection<UUID> ids,
                                    @Param("statuses") Collection<ProductListing.Status> statuses,
                                    @Param("maxStock") int maxStock,
                                    @Param("pattern") String pattern,
                                    Pageable pageable);
}
