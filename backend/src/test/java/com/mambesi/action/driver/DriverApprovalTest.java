package com.mambesi.action.driver;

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
class DriverApprovalTest {

    @Autowired DriverService service;
    @Autowired DriverProfileRepository profiles;
    @Autowired UserRepository users;

    User driver, buyer;

    @BeforeEach
    void setup() {
        driver = user(Role.DRIVER);
        buyer = user(Role.BUYER);
    }

    User user(Role role) {
        User u = new User();
        u.setFullName("Test " + role);
        u.setEmail(UUID.randomUUID() + "@example.test");
        u.setPassword("test-hash");
        u.setRole(role);
        return users.save(u);
    }

    DriverService.ProfileInput good() {
        return new DriverService.ProfileInput("bakkie", "White Toyota Hilux", "ca 123-456", "Cape Town southern suburbs", "082 123 4567");
    }

    @Test
    void newDriverHasNoProfileAndIsNotApproved() {
        assertFalse(service.view(driver).applied());
        assertEquals("NONE", service.view(driver).status());
        assertFalse(service.isApproved(driver.getEmail()));
    }

    @Test
    void applyingCreatesAPendingProfileThatCannotTakeJobs() {
        DriverService.View v = service.saveProfile(driver, good());
        assertEquals("PENDING", v.status());
        assertEquals("BAKKIE", v.vehicleType());
        assertEquals("CA 123-456", v.plateNumber());
        assertEquals("0821234567", v.contactPhone());
        assertFalse(service.isApproved(driver.getEmail()));
    }

    @Test
    void anAdministratorApprovesAndTheDriverCanThenTakeJobs() {
        service.saveProfile(driver, good());
        UUID id = profiles.findByUserEmail(driver.getEmail()).orElseThrow().getId();
        DriverService.AdminView a = service.decide(id, new DriverService.Decision("approve", null), "admin@example.test");
        assertEquals("APPROVED", a.status());
        assertEquals("admin@example.test", a.reviewedBy());
        assertTrue(service.isApproved(driver.getEmail()));
    }

    @Test
    void rejectionNeedsAReasonAndAReapplicationStartsAgain() {
        service.saveProfile(driver, good());
        UUID id = profiles.findByUserEmail(driver.getEmail()).orElseThrow().getId();
        assertThrows(IllegalArgumentException.class,
                () -> service.decide(id, new DriverService.Decision("reject", "  "), "admin@example.test"));
        service.decide(id, new DriverService.Decision("reject", "Phone number not reachable"), "admin@example.test");
        assertEquals("REJECTED", service.view(driver).status());
        assertEquals("Phone number not reachable", service.view(driver).reviewNote());

        DriverService.View again = service.saveProfile(driver, good());
        assertEquals("PENDING", again.status());
        assertNull(again.reviewNote());
    }

    @Test
    void aSuspendedDriverCannotTakeJobsOrEditTheProfile() {
        service.saveProfile(driver, good());
        UUID id = profiles.findByUserEmail(driver.getEmail()).orElseThrow().getId();
        service.decide(id, new DriverService.Decision("approve", null), "admin@example.test");
        service.decide(id, new DriverService.Decision("suspend", "Complaints from two buyers"), "admin@example.test");
        assertFalse(service.isApproved(driver.getEmail()));
        assertThrows(IllegalArgumentException.class, () -> service.saveProfile(driver, good()));
    }

    @Test
    void cannotApproveADriverWhoSentNoDetails() {
        DriverProfile p = new DriverProfile();
        p.setUser(driver);
        p = profiles.save(p);
        UUID id = p.getId();
        assertThrows(IllegalArgumentException.class,
                () -> service.decide(id, new DriverService.Decision("approve", null), "admin@example.test"));
    }

    @Test
    void validationRejectsBadInput() {
        assertThrows(IllegalArgumentException.class, () -> service.saveProfile(driver,
                new DriverService.ProfileInput("spaceship", "x y", "", "Cape Town", "0821234567")));
        assertThrows(IllegalArgumentException.class, () -> service.saveProfile(driver,
                new DriverService.ProfileInput("CAR", "Blue Polo", "", "Cape Town", "12345")));
        assertThrows(IllegalArgumentException.class, () -> service.saveProfile(driver,
                new DriverService.ProfileInput("CAR", "Blue Polo", "", "", "0821234567")));
    }

    @Test
    void onlyDriversCanApply() {
        assertThrows(SecurityException.class, () -> service.saveProfile(buyer, good()));
    }

    @Test
    void payoutNeedsAProfileAndIsShownMasked() {
        DriverService.PayoutInput in = new DriverService.PayoutInput("Capitec", "T Test", "savings", "1234 5678 90", "470010");
        assertThrows(IllegalArgumentException.class, () -> service.savePayout(driver, in));
        service.saveProfile(driver, good());
        DriverService.View v = service.savePayout(driver, in);
        assertTrue(v.payoutSaved());
        assertEquals("******7890", v.accountNumberMasked());
        assertEquals("SAVINGS", v.accountType());
    }

    @Test
    void payoutValidationRejectsShortBranchCode() {
        service.saveProfile(driver, good());
        assertThrows(IllegalArgumentException.class, () -> service.savePayout(driver,
                new DriverService.PayoutInput("Capitec", "T Test", "SAVINGS", "1234567890", "123")));
    }
}
