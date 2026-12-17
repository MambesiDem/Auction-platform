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

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class SellerTypeApprovalTest {

    @Autowired SellerProfileService profiles;
    @PersistenceContext EntityManager em;

    private User seller() {
        User u = new User();
        u.setFullName("Type Seller");
        u.setEmail(UUID.randomUUID() + "@example.test");
        u.setPassword("x");
        u.setRole(Role.SELLER);
        em.persist(u);
        return u;
    }

    private SellerProfileService.ProfileView change(User user, SellerProfile profile, String type) {
        return profiles.update(user, profile.getId(), profile.getDisplayName(), type, "Tagline", "About");
    }

    @Test
    void anIndividualCannotBecomeABusinessWithoutVerification() {
        User user = seller();
        SellerProfile profile = profiles.ensureProfile(user, SellerProfile.Type.INDIVIDUAL);
        assertThrows(IllegalArgumentException.class, () -> change(user, profile, "INFORMAL_BUSINESS"));
    }

    @Test
    void identityVerificationAllowsInformalButNotRegistered() {
        User user = seller();
        SellerProfile profile = profiles.ensureProfile(user, SellerProfile.Type.INDIVIDUAL);
        profile.setVerificationLevel(1);

        assertEquals("INFORMAL_BUSINESS", change(user, profile, "INFORMAL_BUSINESS").sellerType());
        assertThrows(IllegalArgumentException.class, () -> change(user, profile, "REGISTERED_BUSINESS"));
    }

    @Test
    void businessVerificationAllowsRegisteredAndSteppingDownIsAlwaysAllowed() {
        User user = seller();
        SellerProfile profile = profiles.ensureProfile(user, SellerProfile.Type.INDIVIDUAL);
        profile.setVerificationLevel(2);

        assertEquals("REGISTERED_BUSINESS", change(user, profile, "REGISTERED_BUSINESS").sellerType());
        assertEquals("INDIVIDUAL", change(user, profile, "INDIVIDUAL").sellerType());
    }

    @Test
    void anExistingUnverifiedBusinessCanKeepItsTypeWhileEditingOtherDetails() {
        User user = seller();
        SellerProfile profile = profiles.ensureProfile(user, SellerProfile.Type.REGISTERED_BUSINESS);
        assertEquals("REGISTERED_BUSINESS", change(user, profile, "REGISTERED_BUSINESS").sellerType());
    }
}
