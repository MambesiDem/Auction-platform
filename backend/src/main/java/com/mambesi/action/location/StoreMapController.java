package com.mambesi.action.location;

import com.mambesi.action.seller.SellerProfile;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * Public store map. Only locations that are active, offer collection and have a pinned position
 * are listed, so a seller's private delivery origin (for example a home address) is never exposed.
 */
@RestController
@RequestMapping("/api/public/store-map")
public class StoreMapController {

    private static final int MAX_RESULTS = 500;

    public record Pin(UUID locationId,
                      String slug,
                      String storeName,
                      boolean verified,
                      String locationName,
                      String suburb,
                      String city,
                      String province,
                      double latitude,
                      double longitude,
                      String openingHours,
                      String phone) {}

    @PersistenceContext
    private EntityManager em;

    /** GET /api/public/store-map?slug=optional-store-slug */
    @GetMapping
    @Transactional(readOnly = true)
    public List<Pin> pins(@RequestParam(required = false) String slug) {
        String jpql = "select l from StoreLocation l join fetch l.address a join fetch l.sellerProfile p "
                + "where l.status = :locStatus and l.collectionAvailable = true "
                + "and a.latitude is not null and a.longitude is not null "
                + "and p.status = :profStatus "
                + (slug == null || slug.isBlank() ? "" : "and p.slug = :slug ")
                + "order by p.displayName asc, l.name asc";
        var query = em.createQuery(jpql, StoreLocation.class)
                .setParameter("locStatus", StoreLocation.Status.ACTIVE)
                .setParameter("profStatus", SellerProfile.Status.ACTIVE)
                .setMaxResults(MAX_RESULTS);
        if (slug != null && !slug.isBlank()) {
            query.setParameter("slug", slug.trim());
        }
        return query.getResultList().stream()
                .map(l -> new Pin(
                        l.getId(),
                        l.getSellerProfile().getSlug(),
                        l.getSellerProfile().getDisplayName(),
                        l.getSellerProfile().getVerificationLevel() >= 1,
                        l.getName(),
                        l.getAddress().getSuburb(),
                        l.getAddress().getCity(),
                        l.getAddress().getProvince(),
                        l.getAddress().getLatitude().doubleValue(),
                        l.getAddress().getLongitude().doubleValue(),
                        l.getOpeningHours(),
                        l.getPhone()))
                .toList();
    }
}
