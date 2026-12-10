package com.mambesi.action.seller;

import com.mambesi.action.user.Role;
import com.mambesi.action.user.User;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class SellerLogoTest {

    private static final String LOGO = "https://res.cloudinary.com/demo/image/upload/logo.png";

    @Autowired SellerProfileService profiles;
    @Autowired PublicSellerService publicSellers;
    @PersistenceContext EntityManager em;

    private User seller() {
        User u = new User();
        u.setFullName("Logo Seller");
        u.setEmail(UUID.randomUUID() + "@example.test");
        u.setPassword("x");
        u.setRole(Role.SELLER);
        em.persist(u);
        return u;
    }

    private SellerProfileService.ProfileView save(User user, SellerProfile profile, String logo) {
        return profiles.update(user, profile.getId(), profile.getDisplayName(),
                "INDIVIDUAL", "Tagline", "About my business", logo);
    }

    @Test
    void aLogoCanBeAddedKeptAndRemoved() {
        User user = seller();
        SellerProfile profile = profiles.ensureProfile(user, SellerProfile.Type.INDIVIDUAL);

        assertEquals(LOGO, save(user, profile, LOGO).logoUrl());
        assertEquals(LOGO, publicSellers.bySlug(profile.getSlug()).logoUrl());
        assertEquals("About my business", publicSellers.bySlug(profile.getSlug()).about());

        // Leaving the logo out keeps it.
        var kept = profiles.update(user, profile.getId(), profile.getDisplayName(),
                "INDIVIDUAL", "Tagline", "About my business");
        assertEquals(LOGO, kept.logoUrl());

        // A blank logo removes it.
        assertNull(save(user, profile, "  ").logoUrl());
        assertNull(publicSellers.bySlug(profile.getSlug()).logoUrl());
    }

    @Test
    void aLogoMustBeAnHttpsLink() {
        User user = seller();
        SellerProfile profile = profiles.ensureProfile(user, SellerProfile.Type.INDIVIDUAL);

        assertThrows(IllegalArgumentException.class, () -> save(user, profile, "http://example.com/a.png"));
        assertThrows(IllegalArgumentException.class, () -> save(user, profile, "javascript:alert(1)"));
        assertThrows(IllegalArgumentException.class, () -> save(user, profile, "https://example.com/a b.png"));
    }
}
