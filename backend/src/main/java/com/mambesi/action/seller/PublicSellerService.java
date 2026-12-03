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
import java.util.UUID;

/**
 * What a shopper may see about a seller. Public facts only: no email, no commission, no limits.
 */
@Service
public class PublicSellerService {

    @PersistenceContext
    private EntityManager em;

    public record Card(UUID id,
                       String slug,
                       String displayName,
                       String sellerType,
                       boolean verified,
                       LocalDateTime memberSince,
                       long liveAuctions,
                       long liveListings) {}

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

        SellerProfile p = found.get(0);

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

        return new Card(p.getId(), p.getSlug(), p.getDisplayName(), p.getSellerType().name(),
                p.getVerificationLevel() > 0, p.getCreatedAt(), auctions, listings);
    }
}