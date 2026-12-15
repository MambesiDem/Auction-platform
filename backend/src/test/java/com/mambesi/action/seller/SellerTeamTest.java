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

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class SellerTeamTest {

    @Autowired SellerTeamService team;
    @Autowired SellerProfileService profiles;
    @Autowired SellerAccess access;
    @Autowired UserRepository users;

    User owner, helper, buyer;
    SellerProfile store;

    User user(Role role) {
        User u = new User();
        u.setFullName("Test Person");
        u.setEmail(UUID.randomUUID() + "@example.test");
        u.setPassword("test-hash");
        u.setRole(role);
        return users.save(u);
    }

    SellerTeamService.MemberView find(List<SellerTeamService.MemberView> list, User u) {
        return list.stream().filter(m -> m.email().equals(u.getEmail())).findFirst().orElseThrow();
    }

    @BeforeEach
    void setup() {
        owner = user(Role.SELLER);
        helper = user(Role.SELLER);
        buyer = user(Role.BUYER);
        store = profiles.ensureProfile(owner, SellerProfile.Type.INDIVIDUAL);
    }

    @Test
    void theOwnerAddsSomeoneAndTheyGetTheRole() {
        List<SellerTeamService.MemberView> list = team.add(owner, store.getId(), helper.getEmail(), "SALES");

        assertEquals("SALES", find(list, helper).role());
        assertTrue(find(list, owner).owner());
        assertTrue(access.isMember(helper, store.getId()));
        assertTrue(access.membership(helper, store.getId()).orElseThrow().getRole().canFulfil());
        assertFalse(access.membership(helper, store.getId()).orElseThrow().getRole().canManageListings());
    }

    @Test
    void onlySellerAccountsCanBeAdded() {
        assertThrows(IllegalArgumentException.class,
                () -> team.add(owner, store.getId(), buyer.getEmail(), "SALES"));
    }

    @Test
    void anUnknownEmailIsRefused() {
        assertThrows(IllegalArgumentException.class,
                () -> team.add(owner, store.getId(), "nobody-" + UUID.randomUUID() + "@example.test", "SALES"));
    }

    @Test
    void theOwnerRoleCannotBeHandedOut() {
        assertThrows(IllegalArgumentException.class,
                () -> team.add(owner, store.getId(), helper.getEmail(), "OWNER"));
    }

    @Test
    void nobodyCanAddThemselvesTwiceOrAddAnExistingMember() {
        team.add(owner, store.getId(), helper.getEmail(), "VIEWER");
        assertThrows(IllegalArgumentException.class,
                () -> team.add(owner, store.getId(), helper.getEmail(), "SALES"));
    }

    @Test
    void anAdministratorCannotManageTheTeam() {
        team.add(owner, store.getId(), helper.getEmail(), "ADMINISTRATOR");
        User third = user(Role.SELLER);

        assertThrows(SecurityException.class,
                () -> team.add(helper, store.getId(), third.getEmail(), "SALES"));
    }

    @Test
    void aStrangerCannotSeeTheTeam() {
        assertThrows(SecurityException.class, () -> team.list(helper, store.getId()));
    }

    @Test
    void theRoleCanBeChanged() {
        List<SellerTeamService.MemberView> list = team.add(owner, store.getId(), helper.getEmail(), "VIEWER");
        UUID memberId = find(list, helper).memberId();

        List<SellerTeamService.MemberView> after = team.changeRole(owner, store.getId(), memberId, "STORE_MANAGER");

        assertEquals("STORE_MANAGER", find(after, helper).role());
        assertTrue(access.membership(helper, store.getId()).orElseThrow().getRole().canManageListings());
    }

    @Test
    void theOwnerCannotBeChangedOrRemoved() {
        UUID ownerMemberId = find(team.list(owner, store.getId()), owner).memberId();

        assertThrows(IllegalArgumentException.class,
                () -> team.changeRole(owner, store.getId(), ownerMemberId, "SALES"));
    }

    @Test
    void theOwnerCannotBeRemoved() {
        UUID ownerMemberId = find(team.list(owner, store.getId()), owner).memberId();

        assertThrows(IllegalArgumentException.class,
                () -> team.remove(owner, store.getId(), ownerMemberId));
    }

    @Test
    void removingSomeoneEndsTheirAccessAndTheyCanBeAddedAgain() {
        List<SellerTeamService.MemberView> list = team.add(owner, store.getId(), helper.getEmail(), "SALES");
        UUID memberId = find(list, helper).memberId();

        List<SellerTeamService.MemberView> after = team.remove(owner, store.getId(), memberId);

        assertTrue(after.stream().noneMatch(m -> m.email().equals(helper.getEmail())));
        assertFalse(access.isMember(helper, store.getId()));

        List<SellerTeamService.MemberView> again = team.add(owner, store.getId(), helper.getEmail(), "VIEWER");
        assertEquals("VIEWER", find(again, helper).role());
        assertTrue(access.isMember(helper, store.getId()));
    }

    @Test
    void anEmptyPersonalStoreIsClosedSoStaffWorkInOneStoreOnly() {
        // Opening the seller area gives every seller an empty store of their own.
        SellerProfile personal = profiles.ensureProfile(helper, SellerProfile.Type.INDIVIDUAL);
        assertTrue(access.isMember(helper, personal.getId()));

        team.add(owner, store.getId(), helper.getEmail(), "SALES");

        assertFalse(access.isMember(helper, personal.getId()));
        assertEquals(java.util.Set.of(store.getId()), access.profileIds(helper));
        assertEquals(store.getId(), profiles.ensureProfile(helper, SellerProfile.Type.INDIVIDUAL).getId());
    }

    @Test
    void someoneWhoWorksForAnotherStoreCannotBeAdded() {
        User otherOwner = user(Role.SELLER);
        SellerProfile otherStore = profiles.ensureProfile(otherOwner, SellerProfile.Type.INDIVIDUAL);
        team.add(otherOwner, otherStore.getId(), helper.getEmail(), "SALES");

        assertThrows(IllegalArgumentException.class,
                () -> team.add(owner, store.getId(), helper.getEmail(), "SALES"));
    }

    @Test
    void someoneWhoRunsAStoreWithATeamCannotBeAdded() {
        User busyOwner = user(Role.SELLER);
        SellerProfile busyStore = profiles.ensureProfile(busyOwner, SellerProfile.Type.INDIVIDUAL);
        team.add(busyOwner, busyStore.getId(), user(Role.SELLER).getEmail(), "SALES");

        assertThrows(IllegalArgumentException.class,
                () -> team.add(owner, store.getId(), busyOwner.getEmail(), "SALES"));
    }

    @Test
    void aRemovedPersonGetsAFreshStoreOfTheirOwn() {
        List<SellerTeamService.MemberView> list = team.add(owner, store.getId(), helper.getEmail(), "SALES");
        team.remove(owner, store.getId(), find(list, helper).memberId());

        assertTrue(access.profileIds(helper).isEmpty());
        SellerProfile fresh = profiles.ensureProfile(helper, SellerProfile.Type.INDIVIDUAL);
        assertNotEquals(store.getId(), fresh.getId());
    }

    @Test
    void onlyOwnersAndAdministratorsSeeTheMoney() {
        assertTrue(SellerMember.Role.OWNER.canViewFinances());
        assertTrue(SellerMember.Role.ADMINISTRATOR.canViewFinances());
        assertFalse(SellerMember.Role.STORE_MANAGER.canViewFinances());
        assertFalse(SellerMember.Role.SALES.canViewFinances());
        assertFalse(SellerMember.Role.VIEWER.canViewFinances());
    }
}
