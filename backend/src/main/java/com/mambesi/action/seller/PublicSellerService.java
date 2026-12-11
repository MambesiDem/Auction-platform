package com.mambesi.action.seller;

import com.mambesi.action.common.AppTime;
import com.mambesi.action.listing.ProductListing;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/**
 * What a shopper may see about a seller. Public facts only: no email, no commission, no limits.
 */
@Service
public class PublicSellerService {

    private static final int MAX_PAGE_SIZE = 50;

    @PersistenceContext
    private EntityManager em;

    @org.springframework.beans.factory.annotation.Autowired
    private SellerFollowRepository follows;

    public record Card(UUID id,
                       String slug,
                       String displayName,
                       String sellerType,
                       boolean verified,
                       LocalDateTime memberSince,
                       long liveAuctions,
                       long liveListings,
                       Double averageRating,
                       long reviewCount,
                       String tagline,
                       String about,
                       long followers,
                       String logoUrl) {}

    /** One page of the Stores directory. */
    public record Directory(List<Card> items, int page, int size, long total, boolean hasMore) {}

    @Transactional(readOnly = true)
    public Card bySlug(String slug) {
        var found = em.createQuery(
                        "select p from SellerProfile p where p.slug = :slug and p.status = :status",
                        SellerProfile.class)
                .setParameter("slug", slug)
                .setParameter("status", SellerProfile.Status.ACTIVE)
                .setMaxResults(1)
                .getResultList();

        if (found.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Seller not found");
        }

        return card(found.get(0));
    }

    /**
     * Active stores only, sorted by name. The optional text matches part of the store name.
     * The counts cost three small queries per store; batch them if pages ever get large.
     */
    @Transactional(readOnly = true)
    public Directory search(String q, int page, int size) {
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        int safePage = Math.max(page, 0);
        String cleaned = q == null ? "" : q.replaceAll("[%_\\\\]", "").trim().toLowerCase();
        String pattern = "%" + cleaned + "%";

        long total = em.createQuery(
                        "select count(p) from SellerProfile p "
                                + "where p.status = :status and lower(p.displayName) like :pattern",
                        Long.class)
                .setParameter("status", SellerProfile.Status.ACTIVE)
                .setParameter("pattern", pattern)
                .getSingleResult();

        List<SellerProfile> rows = em.createQuery(
                        "select p from SellerProfile p "
                                + "where p.status = :status and lower(p.displayName) like :pattern "
                                + "order by lower(p.displayName), p.id",
                        SellerProfile.class)
                .setParameter("status", SellerProfile.Status.ACTIVE)
                .setParameter("pattern", pattern)
                .setFirstResult(safePage * safeSize)
                .setMaxResults(safeSize)
                .getResultList();

        List<Card> items = rows.stream().map(this::card).toList();
        boolean hasMore = (long) (safePage + 1) * safeSize < total;
        return new Directory(items, safePage, safeSize, total, hasMore);
    }

    private Card card(SellerProfile p) {
        long auctions = em.createQuery(
                        "select count(a) from AuctionItem a "
                                + "where a.sellerProfile.id = :id and a.isActive = true and a.endTime > :now",
                        Long.class)
                .setParameter("id", p.getId())
                .setParameter("now", AppTime.now())
                .getSingleResult();

        long listings = em.createQuery(
                        "select count(l) from ProductListing l "
                                + "where l.sellerProfile.id = :id and l.status = :status and l.stockQuantity > 0",
                        Long.class)
                .setParameter("id", p.getId())
                .setParameter("status", ProductListing.Status.PUBLISHED)
                .getSingleResult();

        Object[] stats = em.createQuery(
                        "select count(r), avg(r.rating) from SellerReview r where r.sellerProfile.id = :id",
                        Object[].class)
                .setParameter("id", p.getId())
                .getSingleResult();

        long reviewCount = stats[0] == null ? 0L : ((Number) stats[0]).longValue();
        Double average = stats[1] == null ? null : Math.round(((Number) stats[1]).doubleValue() * 10) / 10.0;

        return new Card(p.getId(), p.getSlug(), p.getDisplayName(), p.getSellerType().name(),
                p.getVerificationLevel() > 0, p.getCreatedAt(), auctions, listings,
                average, reviewCount, p.getTagline(), p.getAbout(),
                follows.countBySellerProfileId(p.getId()), p.getLogoUrl());
    }
}