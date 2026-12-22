package com.mambesi.action.user;

import com.mambesi.action.common.AppTime;
import com.mambesi.action.notification.EmailService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.LocalDateTime;

/**
 * Six-digit codes sent by email, for confirming a new account and for resetting a password.
 *
 * Limits: a code lasts 10 minutes, allows 5 wrong tries, a new one can be asked for once a
 * minute, and at most 5 are sent per hour per address and purpose. The counters live on the row
 * and are never cleared by a wrong guess, so guessing cannot be restarted by asking again.
 */
@Service
public class OtpService {

    static final int CODE_MINUTES = 10;
    static final int MAX_ATTEMPTS = 5;
    static final int COOLDOWN_SECONDS = 60;
    static final int MAX_SENDS_PER_HOUR = 5;

    static final String INVALID = "That code is not right or has expired. Ask for a new one.";

    private final EmailOtpRepository codes;
    private final PasswordEncoder encoder;
    private final EmailService email;
    private final SecureRandom random = new SecureRandom();

    public OtpService(EmailOtpRepository codes, PasswordEncoder encoder, EmailService email) {
        this.codes = codes;
        this.encoder = encoder;
        this.email = email;
    }

    /** Creates a fresh code for the address and emails it. Throws if it cannot be sent. */
    public void issue(String address, EmailOtp.Purpose purpose) {
        LocalDateTime now = AppTime.now();

        EmailOtp otp = codes.findByEmailAndPurpose(address, purpose).orElseGet(() -> {
            EmailOtp fresh = new EmailOtp();
            fresh.setEmail(address);
            fresh.setPurpose(purpose);
            fresh.setCodeHash("-");
            fresh.setExpiresAt(now.minusMinutes(1));
            fresh.setLastSentAt(now.minusDays(1));
            fresh.setWindowStart(now);
            fresh.setSendsInWindow(0);
            return fresh;
        });

        if (otp.getLastSentAt().plusSeconds(COOLDOWN_SECONDS).isAfter(now)) {
            throw new IllegalArgumentException("Please wait a minute before asking for another code.");
        }
        if (otp.getWindowStart().plusHours(1).isBefore(now)) {
            otp.setWindowStart(now);
            otp.setSendsInWindow(0);
        }
        if (otp.getSendsInWindow() >= MAX_SENDS_PER_HOUR) {
            throw new IllegalArgumentException("Too many codes were requested. Please try again in an hour.");
        }

        String code = String.format("%06d", random.nextInt(1_000_000));
        int sendsBefore = otp.getSendsInWindow();
        LocalDateTime lastSentBefore = otp.getLastSentAt();

        otp.setCodeHash(encoder.encode(code));
        otp.setExpiresAt(now.plusMinutes(CODE_MINUTES));
        otp.setAttempts(0);
        otp.setLastSentAt(now);
        otp.setSendsInWindow(sendsBefore + 1);
        otp = codes.save(otp);

        boolean sent = email.sendNow(address, subject(purpose), body(purpose, code));
        if (!sent) {
            // Give the person their try back, so a failed email does not lock them out for a minute.
            otp.setLastSentAt(lastSentBefore);
            otp.setSendsInWindow(sendsBefore);
            codes.save(otp);
            throw new IllegalStateException("We could not send the email. Please try again in a moment.");
        }
    }

    /** Checks a code. Returns normally only for a right, unexpired code, which is then used up. */
    public void verify(String address, EmailOtp.Purpose purpose, String code) {
        EmailOtp otp = codes.findByEmailAndPurpose(address, purpose)
                .orElseThrow(() -> new IllegalArgumentException(INVALID));

        if (otp.getExpiresAt().isBefore(AppTime.now())) {
            throw new IllegalArgumentException(INVALID);
        }
        if (otp.getAttempts() >= MAX_ATTEMPTS) {
            throw new IllegalArgumentException("Too many wrong tries. Ask for a new code.");
        }
        if (code == null || !encoder.matches(code.trim(), otp.getCodeHash())) {
            otp.setAttempts(otp.getAttempts() + 1);
            codes.save(otp);
            throw new IllegalArgumentException(INVALID);
        }
        codes.delete(otp);
    }

    private static String subject(EmailOtp.Purpose purpose) {
        return purpose == EmailOtp.Purpose.VERIFY_EMAIL
                ? "Confirm your email" : "Reset your password";
    }

    private static String body(EmailOtp.Purpose purpose, String code) {
        String intro = purpose == EmailOtp.Purpose.VERIFY_EMAIL
                ? "Welcome! Use this code to confirm your email address:"
                : "Use this code to reset your password:";
        return intro + "\n\n    " + code + "\n\n"
                + "It works for " + CODE_MINUTES + " minutes. "
                + "If you did not ask for it, you can ignore this email; nothing will change.\n\n"
                + "Never share this code with anyone.";
    }
}
