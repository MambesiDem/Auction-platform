package com.mambesi.action.verification;

import com.mambesi.action.seller.SellerProfile;
import com.mambesi.action.seller.SellerProfileRepository;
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
class VerificationTest {

    @Autowired VerificationService service;
    @Autowired SellerProfileService profiles;
    @Autowired SellerProfileRepository profileRepo;
    @Autowired UserRepository users;

    User owner, stranger, admin;
    SellerProfile profile;

    User user(Role role) {
        User u = new User();
        u.setFullName("Test");
        u.setEmail(UUID.randomUUID() + "@example.test");
        u.setPassword("test-hash");
        u.setRole(role);
        return users.save(u);
    }

    @BeforeEach
    void setup() {
        owner = user(Role.SELLER);
        stranger = user(Role.SELLER);
        admin = user(Role.ADMIN);
        profile = profiles.ensureProfile(owner, SellerProfile.Type.INDIVIDUAL);
        profiles.ensureProfile(stranger, SellerProfile.Type.INDIVIDUAL);
    }

    VerificationService.Input identity() {
        return new VerificationService.Input("IDENTITY", "T Test", "", "0821234567");
    }

    @Test
    void approvalRaisesTheLevel() {
        service.submit(owner, profile.getId(), identity());
        UUID id = service.pending().stream()
                .filter(a -> a.sellerProfileId().equals(profile.getId())).findFirst().orElseThrow().id();

        service.review(admin, id, true, null);

        assertEquals(1, profileRepo.findById(profile.getId()).orElseThrow().getVerificationLevel());
        assertEquals("APPROVED", service.mine(owner, profile.getId()).latest().status());
    }

    @Test
    void decliningNeedsAReasonAndKeepsTheLevel() {
        service.submit(owner, profile.getId(), identity());
        UUID id = service.pending().stream()
                .filter(a -> a.sellerProfileId().equals(profile.getId())).findFirst().orElseThrow().id();

        assertThrows(IllegalArgumentException.class, () -> service.review(admin, id, false, " "));
        assertEquals(0, profileRepo.findById(profile.getId()).orElseThrow().getVerificationLevel());
    }

    @Test
    void onlyOneRequestAtATime() {
        service.submit(owner, profile.getId(), identity());
        assertThrows(IllegalArgumentException.class, () -> service.submit(owner, profile.getId(), identity()));
    }

    @Test
    void businessNeedsARegistrationNumber() {
        assertThrows(IllegalArgumentException.class, () -> service.submit(owner, profile.getId(),
                new VerificationService.Input("BUSINESS", "T Test Pty Ltd", "", "0821234567")));
    }

    @Test
    void strangersCannotSeeOrRequest() {
        assertThrows(SecurityException.class, () -> service.mine(stranger, profile.getId()));
        assertThrows(SecurityException.class, () -> service.submit(stranger, profile.getId(), identity()));
    }
}
