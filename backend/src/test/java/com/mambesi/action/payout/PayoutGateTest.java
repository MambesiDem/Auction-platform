package com.mambesi.action.payout;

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
class PayoutGateTest {

    @Autowired PayoutGate gate;
    @Autowired PayoutDetailsService payoutDetails;
    @Autowired SellerProfileService profiles;
    @Autowired SellerProfileRepository profileRepo;
    @Autowired UserRepository users;

    User owner;
    SellerProfile store;

    @BeforeEach
    void setup() {
        owner = new User();
        owner.setFullName("Test");
        owner.setEmail(UUID.randomUUID() + "@example.test");
        owner.setPassword("test-hash");
        owner.setRole(Role.SELLER);
        owner = users.save(owner);
        store = profiles.ensureProfile(owner, SellerProfile.Type.INDIVIDUAL);
    }

    void saveDetails() {
        payoutDetails.save(owner, store.getId(),
                new PayoutDetailsService.Input("Capitec", "T Test", "SAVINGS", "1234567890", "470010"));
    }

    void verify() {
        store.setVerificationLevel(1);
        profileRepo.save(store);
    }

    @Test
    void noStoreCannotBePaid() {
        assertThrows(IllegalArgumentException.class, () -> gate.requirePayable(null));
    }

    @Test
    void anUnverifiedStoreCannotBePaid() {
        saveDetails();
        assertThrows(IllegalArgumentException.class, () -> gate.requirePayable(store));
    }

    @Test
    void aVerifiedStoreWithoutBankDetailsCannotBePaid() {
        verify();
        assertThrows(IllegalArgumentException.class, () -> gate.requirePayable(store));
    }

    @Test
    void aVerifiedStoreWithBankDetailsCanBePaid() {
        verify();
        saveDetails();
        assertDoesNotThrow(() -> gate.requirePayable(store));
    }
}
