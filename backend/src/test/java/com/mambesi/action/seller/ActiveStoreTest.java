package com.mambesi.action.seller;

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
class ActiveStoreTest {

    @Autowired SellerAccess access;
    @Autowired SellerProfileService profiles;
    @Autowired SellerProfileRepository profileRepo;
    @Autowired SellerMemberRepository memberRepo;
    @Autowired UserRepository users;

    User worker, stranger;
    SellerProfile own, employer;

    User user() {
        User u = new User();
        u.setFullName("Test");
        u.setEmail(UUID.randomUUID() + "@example.test");
        u.setPassword("test-hash");
        u.setRole(Role.SELLER);
        return users.save(u);
    }

    @BeforeEach
    void setup() {
        worker = user();
        stranger = user();
        own = profiles.ensureProfile(worker, SellerProfile.Type.INDIVIDUAL);

        // A second store the person also belongs to, for example an employer.
        employer = new SellerProfile();
        employer.setSellerType(SellerProfile.Type.REGISTERED_BUSINESS);
        employer.setDisplayName("Employer Store");
        employer.setSlug("employer-" + UUID.randomUUID().toString().substring(0, 8));
        employer = profileRepo.save(employer);
        memberRepo.save(new SellerMember(employer, worker, SellerMember.Role.SALES));
    }

    @Test
    void withoutAChoiceTheOldestStoreIsActive() {
        assertEquals(own.getId(), access.activeProfileId(worker).orElseThrow());
        assertEquals(java.util.Set.of(own.getId()), access.profileIds(worker));
    }

    @Test
    void switchingChangesEveryStoreScopedList() {
        access.setActiveProfile(worker, employer.getId());

        assertEquals(employer.getId(), access.activeProfileId(worker).orElseThrow());
        assertEquals(java.util.Set.of(employer.getId()), access.profileIds(worker));
        assertEquals(employer.getId(), profiles.ensureProfile(worker, SellerProfile.Type.INDIVIDUAL).getId());
    }

    @Test
    void youCannotSwitchToAStoreYouDoNotBelongTo() {
        assertThrows(SecurityException.class, () -> access.setActiveProfile(stranger, employer.getId()));
    }

    @Test
    void aNewSellerWithNoStoreHasNoActiveStore() {
        User fresh = user();
        assertTrue(access.activeProfileId(fresh).isEmpty());
        assertTrue(access.profileIds(fresh).isEmpty());
    }
}
