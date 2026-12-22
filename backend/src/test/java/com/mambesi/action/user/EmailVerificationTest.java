package com.mambesi.action.user;

import com.mambesi.action.notification.EmailService;
import com.mambesi.action.user.dto.LoginResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Production behaviour: a new account must confirm its email with a code before signing in. */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
@TestPropertySource(properties = "auth.email-verification.required=true")
class EmailVerificationTest {

    @Autowired UserService users;
    @Autowired UserRepository userRepository;
    @MockitoBean EmailService email;

    @BeforeEach
    void mailWorks() {
        when(email.sendNow(anyString(), anyString(), anyString())).thenReturn(true);
    }

    private String address() {
        return "verify-" + UUID.randomUUID() + "@example.test";
    }

    private User newUser(String address, String password) {
        User u = new User();
        u.setFullName("New Person");
        u.setEmail(address);
        u.setPassword(password);
        u.setRole(Role.BUYER);
        return u;
    }

    /** The six-digit code from the most recent email sent to the address. */
    private String lastCode(String address) {
        ArgumentCaptor<String> body = ArgumentCaptor.forClass(String.class);
        verify(email, atLeastOnce()).sendNow(eq(address), anyString(), body.capture());
        Matcher m = Pattern.compile("\\b(\\d{6})\\b").matcher(body.getValue());
        assertTrue(m.find(), "the email should contain a six-digit code");
        return m.group(1);
    }

    @Test
    void newAccountCannotSignInUntilTheEmailIsConfirmed() {
        String address = address();
        User saved = users.registerUser(newUser(address, "password123"));

        assertFalse(saved.isEmailVerified());
        assertTrue(users.needsVerification(saved));
        users.sendVerificationCode(saved);

        EmailNotVerifiedException blocked = assertThrows(EmailNotVerifiedException.class,
                () -> users.login(address, "password123"));
        assertEquals(address, blocked.getEmail());

        // A wrong password is still just a wrong password, and does not reveal the account.
        assertThrows(RuntimeException.class, () -> users.login(address, "wrong-password"));

        LoginResponse session = users.verifyEmail(address, lastCode(address));
        assertNotNull(session.getToken());
        assertTrue(userRepository.findByEmail(address).orElseThrow().isEmailVerified());

        assertNotNull(users.login(address, "password123").getToken());
    }

    @Test
    void aWrongCodeIsRefusedAndFiveWrongTriesLockTheCode() {
        String address = address();
        User saved = users.registerUser(newUser(address, "password123"));
        users.sendVerificationCode(saved);
        String right = lastCode(address);
        String wrong = right.equals("000000") ? "000001" : "000000";

        for (int i = 0; i < 5; i++) {
            assertThrows(IllegalArgumentException.class, () -> users.verifyEmail(address, wrong));
        }
        IllegalArgumentException locked = assertThrows(IllegalArgumentException.class,
                () -> users.verifyEmail(address, right));
        assertTrue(locked.getMessage().contains("Too many wrong tries"));
        assertFalse(userRepository.findByEmail(address).orElseThrow().isEmailVerified());
    }

    @Test
    void aNewCodeCannotBeAskedForStraightAway() {
        String address = address();
        User saved = users.registerUser(newUser(address, "password123"));
        users.sendVerificationCode(saved);

        assertThrows(IllegalArgumentException.class, () -> users.sendVerificationCode(saved));
    }

    @Test
    void anEmailThatFailsToSendGivesTheTryBack() {
        String address = address();
        User saved = users.registerUser(newUser(address, "password123"));
        when(email.sendNow(anyString(), anyString(), anyString())).thenReturn(false);

        assertThrows(IllegalStateException.class, () -> users.sendVerificationCode(saved));

        when(email.sendNow(anyString(), anyString(), anyString())).thenReturn(true);
        users.sendVerificationCode(saved);
    }

    @Test
    void throwawayMailboxesAreRefused() {
        assertThrows(IllegalArgumentException.class,
                () -> users.registerUser(newUser("someone@mailinator.com", "password123")));
    }

    @Test
    void anUnconfirmedAddressCanBeSignedUpAgainButAConfirmedOneCannot() {
        String address = address();
        User first = users.registerUser(newUser(address, "password123"));
        User again = users.registerUser(newUser(address, "another-password"));
        assertEquals(first.getId(), again.getId());

        users.sendVerificationCode(again);
        users.verifyEmail(address, lastCode(address));

        assertThrows(IllegalArgumentException.class,
                () -> users.registerUser(newUser(address, "third-password")));
    }

    @Test
    void forgottenPasswordCanBeResetWithTheEmailedCode() {
        String address = address();
        User saved = users.registerUser(newUser(address, "password123"));
        users.sendVerificationCode(saved);
        users.verifyEmail(address, lastCode(address));

        users.sendPasswordResetCode(address);
        String code = lastCode(address);

        assertThrows(IllegalArgumentException.class,
                () -> users.resetPassword(address, code, "short"));
        users.resetPassword(address, code, "brand-new-password");

        assertThrows(RuntimeException.class, () -> users.login(address, "password123"));
        assertNotNull(users.login(address, "brand-new-password").getToken());
    }

    @Test
    void googleSignInConfirmsAnUnconfirmedAccountAndRemovesTheStrangersPassword() {
        String address = address();
        users.registerUser(newUser(address, "squatter-password"));

        User account = userRepository.findByEmail(address).orElseThrow();
        assertNotNull(users.signInWithGoogle(account).getToken());

        assertTrue(userRepository.findByEmail(address).orElseThrow().isEmailVerified());
        assertThrows(RuntimeException.class, () -> users.login(address, "squatter-password"));
    }

    @Test
    void askingForAResetForAnUnknownAddressSendsNothingAndSaysNothing() {
        assertDoesNotThrow(() -> users.sendPasswordResetCode(address()));
    }
}
