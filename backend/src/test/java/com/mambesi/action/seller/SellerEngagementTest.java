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
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class SellerEngagementTest {

    @Autowired SellerEngagementService engagement;
    @Autowired PublicSellerService publicSellers;
    @PersistenceContext EntityManager em;

    private User user(Role role) {
        User u = new User();
        u.setFullName("Test User");
        u.setEmail(UUID.randomUUID() + "@example.test");
        u.setPassword("x");
        u.setRole(role);
        em.persist(u);
        return u;
    }

    private SellerProfile store() {
        SellerProfile p = new SellerProfile();
        p.setSellerType(SellerProfile.Type.INDIVIDUAL);
        p.setDisplayName("Engagement Test " + UUID.randomUUID());
        p.setSlug("e-" + UUID.randomUUID());
        em.persist(p);
        return p;
    }

    @Test
    void followingAndUnfollowingUpdatesTheCount() {
        User buyer = user(Role.BUYER);
        SellerProfile profile = store();

        var followed = engagement.follow(buyer, profile.getSlug());
        assertTrue(followed.following());
        assertEquals(1, followed.followers());

        // Following twice does not double count.
        assertEquals(1, engagement.follow(buyer, profile.getSlug()).followers());
        assertEquals(1, publicSellers.bySlug(profile.getSlug()).followers());
        assertEquals(1, engagement.followedBy(buyer).size());

        var unfollowed = engagement.unfollow(buyer, profile.getSlug());
        assertFalse(unfollowed.following());
        assertEquals(0, unfollowed.followers());
    }

    @Test
    void ownersCannotFollowOrReportTheirOwnStore() {
        User owner = user(Role.SELLER);
        SellerProfile profile = store();
        em.persist(new SellerMember(profile, owner, SellerMember.Role.OWNER));
        em.flush();

        assertThrows(IllegalArgumentException.class,
                () -> engagement.follow(owner, profile.getSlug()));
        assertThrows(IllegalArgumentException.class,
                () -> engagement.report(owner, profile.getSlug(), "SCAM", null));
    }

    @Test
    void reportNeedsAReasonAndOnlyOneOpenReportPerBuyer() {
        User buyer = user(Role.BUYER);
        SellerProfile profile = store();

        assertThrows(IllegalArgumentException.class,
                () -> engagement.report(buyer, profile.getSlug(), "NONSENSE", null));
        assertThrows(IllegalArgumentException.class,
                () -> engagement.report(buyer, profile.getSlug(), "OTHER", "short"));

        engagement.report(buyer, profile.getSlug(), "SCAM", "Took payment and never shipped");

        assertThrows(IllegalArgumentException.class,
                () -> engagement.report(buyer, profile.getSlug(), "ABUSIVE", null));
    }

    @Test
    void adminCanResolveAReportAndANewOneIsAllowedAfterwards() {
        User buyer = user(Role.BUYER);
        User admin = user(Role.ADMIN);
        SellerProfile profile = store();

        engagement.report(buyer, profile.getSlug(), "NOT_AS_DESCRIBED", "Item was damaged");

        var open = engagement.listReports("OPEN").stream()
                .filter(r -> r.sellerSlug().equals(profile.getSlug())).toList();
        assertEquals(1, open.size());
        assertEquals(1, open.get(0).openReportsAboutSeller());

        var resolved = engagement.resolve(admin, open.get(0).id(), "DISMISSED", "No evidence");
        assertEquals("DISMISSED", resolved.status());
        assertEquals(admin.getEmail(), resolved.resolvedBy());

        assertThrows(IllegalArgumentException.class,
                () -> engagement.resolve(admin, open.get(0).id(), "OPEN", null));

        engagement.report(buyer, profile.getSlug(), "SCAM", "Another issue");
    }

    @Test
    void aBuyerCannotSendMoreThanFiveReportsADay() {
        User buyer = user(Role.BUYER);
        for (int i = 0; i < 5; i++) {
            engagement.report(buyer, store().getSlug(), "SCAM", "Problem " + i);
        }
        assertThrows(IllegalArgumentException.class,
                () -> engagement.report(buyer, store().getSlug(), "SCAM", "One too many"));
    }
}
