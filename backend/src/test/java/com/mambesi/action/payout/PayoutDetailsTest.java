package com.mambesi.action.payout;

import com.mambesi.action.seller.SellerProfile;
import com.mambesi.action.seller.SellerProfileService;
import com.mambesi.action.user.Role;
import com.mambesi.action.user.User;
import com.mambesi.action.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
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
class PayoutDetailsTest {

    @Autowired PayoutDetailsService service;
    @Autowired SellerProfileService profiles;
    @Autowired UserRepository users;

    User owner, stranger;
    SellerProfile profile;

    @BeforeEach
    void setup() {
        owner = user();
        stranger = user();
        profile = profiles.ensureProfile(owner, SellerProfile.Type.INDIVIDUAL);
        profiles.ensureProfile(stranger, SellerProfile.Type.INDIVIDUAL);
    }

    User user() {
        User u = new User();
        u.setFullName("Test");
        u.setEmail(UUID.randomUUID() + "@example.test");
        u.setPassword("test-hash");
        u.setRole(Role.SELLER);
        return users.save(u);
    }

    PayoutDetailsService.Input good() {
        return new PayoutDetailsService.Input("Capitec", "T Test", "SAVINGS", "1234 5678 90", "470010");
    }

    @Test
    void maskShowsOnlyTheLastFourDigits() {
        assertEquals("******7890", PayoutDetailsService.mask("1234567890"));
        assertEquals("", PayoutDetailsService.mask(null));
    }

    @Test
    void ownerSavesAndSeesOnlyMaskedNumber() {
        PayoutDetailsService.SellerView v = service.save(owner, profile.getId(), good());

        assertTrue(v.saved());
        assertEquals("******7890", v.accountNumberMasked());
        assertEquals(1, service.adminList().stream()
                .filter(a -> a.sellerProfileId().equals(profile.getId()) && a.accountNumber().equals("1234567890"))
                .count());
    }

    @Test
    void anotherSellerCannotReadOrChangeThem() {
        service.save(owner, profile.getId(), good());

        assertThrows(SecurityException.class, () -> service.view(stranger, profile.getId()));
        assertThrows(SecurityException.class, () -> service.save(stranger, profile.getId(), good()));
    }

    @Test
    void badDetailsAreRefused() {
        UUID id = profile.getId();
        assertThrows(IllegalArgumentException.class, () -> service.save(owner, id,
                new PayoutDetailsService.Input("Capitec", "T Test", "SAVINGS", "12", "470010")));
        assertThrows(IllegalArgumentException.class, () -> service.save(owner, id,
                new PayoutDetailsService.Input("Capitec", "T Test", "SAVINGS", "1234567890", "47")));
        assertThrows(IllegalArgumentException.class, () -> service.save(owner, id,
                new PayoutDetailsService.Input("Capitec", "T Test", "GOLD", "1234567890", "470010")));
    }

    @Test
    void nothingSavedYetIsReportedAsNotSaved() {
        PayoutDetailsService.SellerView v = service.view(owner, profile.getId());
        assertFalse(v.saved());
        assertTrue(v.canEdit());
    }
}
