package com.mambesi.action.user;

import com.mambesi.action.security.JwtService;
import com.mambesi.action.user.dto.LoginResponse;
import com.mambesi.action.user.dto.UserResponse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import org.springframework.beans.factory.annotation.Value;

import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final OtpService otpService;

    // On in production: a new account must confirm its email before it can sign in.
    @Value("${auth.email-verification.required:false}")
    private boolean verificationRequired;

    // Throwaway-mailbox providers. Refused only when verification is required.
    private static final Set<String> DISPOSABLE_DOMAINS = Set.of(
            "mailinator.com", "guerrillamail.com", "guerrillamail.net", "10minutemail.com",
            "10minutemail.net", "tempmail.com", "temp-mail.org", "throwawaymail.com",
            "yopmail.com", "trashmail.com", "sharklasers.com", "getnada.com", "maildrop.cc",
            "dispostable.com", "fakeinbox.com", "mintemail.com", "mailnesia.com", "tempail.com",
            "emailondeck.com", "mohmal.com", "burnermail.io", "spamgourmet.com");

    public UserService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService,
                       OtpService otpService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.otpService = otpService;
    }

    public boolean isVerificationRequired() {
        return verificationRequired;
    }

    // A random password nobody knows (36 characters: BCrypt accepts at most 72 bytes).
    private static String unusablePassword() {
        return UUID.randomUUID().toString();
    }

    // BCrypt cannot hash more than 72 bytes, so refuse longer passwords with a clear message.
    private static void checkPasswordLength(String password) {
        if (password != null
                && password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) {
            throw new IllegalArgumentException("Password is too long. Use at most 72 characters.");
        }
    }

    private static String normalize(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    public User registerUser(User user) {
        if (user.getRole() == null || user.getRole() == Role.ADMIN) throw new IllegalArgumentException("Choose buyer, seller or driver. Admin accounts cannot be registered publicly.");
        user.setEmail(normalize(user.getEmail()));
        checkPasswordLength(user.getPassword());

        if (verificationRequired) {
            String domain = user.getEmail().substring(user.getEmail().indexOf('@') + 1);
            if (DISPOSABLE_DOMAINS.contains(domain)) {
                throw new IllegalArgumentException("Please use a real email address. Temporary mailboxes are not accepted.");
            }
        }

        User existing = userRepository.findByEmail(user.getEmail()).orElse(null);
        if (existing != null) {
            // Someone who never confirmed this address may start again, so a stranger cannot
            // block an address by signing up with it first.
            if (verificationRequired && !existing.isEmailVerified() && !existing.isBanned()) {
                existing.setFullName(user.getFullName());
                existing.setPassword(passwordEncoder.encode(user.getPassword()));
                existing.setRole(user.getRole());
                return userRepository.save(existing);
            }
            throw new IllegalArgumentException("Email already in use.");
        }

        user.setPassword(passwordEncoder.encode(user.getPassword()));
        user.setEmailVerified(!verificationRequired);
        return userRepository.save(user);
    }

    /** True when this new account must confirm its email before signing in. */
    public boolean needsVerification(User user) {
        return verificationRequired && !user.isEmailVerified();
    }

    /** Emails a confirmation code to a new account. */
    public void sendVerificationCode(User user) {
        otpService.issue(user.getEmail(), EmailOtp.Purpose.VERIFY_EMAIL);
    }

    /** Creates an account for a person whose email Google has already confirmed. */
    public User registerGoogleUser(User user) {
        if (user.getRole() == null || user.getRole() == Role.ADMIN) throw new IllegalArgumentException("Choose buyer, seller or driver. Admin accounts cannot be registered publicly.");
        user.setEmail(normalize(user.getEmail()));
        if (userRepository.existsByEmail(user.getEmail())) throw new IllegalArgumentException("Email already in use.");
        // Nobody knows this password; the person signs in with Google, or resets it by email.
        user.setPassword(passwordEncoder.encode(unusablePassword()));
        user.setEmailVerified(true);
        return userRepository.save(user);
    }

    /** Signs a person in whose identity is already proven (Google, or a confirmed code). */
    public LoginResponse startSession(User user) {
        if (user.isBanned()) {
            throw new RuntimeException("Your account has been suspended.");
        }
        return new LoginResponse(
                jwtService.generateToken(user.getEmail()),
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getRole()
        );
    }

    /**
     * Google confirmed this mailbox, so an existing unconfirmed account becomes confirmed.
     * Its password is replaced, because whoever set it never proved they own the address
     * (it may have been a stranger signing up with someone else's email).
     */
    public LoginResponse signInWithGoogle(User user) {
        if (!user.isEmailVerified()) {
            user.setPassword(passwordEncoder.encode(unusablePassword()));
            user.setEmailVerified(true);
            user = userRepository.save(user);
        }
        return startSession(user);
    }

    /** Confirms the email with the emailed code and signs the person in. */
    public LoginResponse verifyEmail(String email, String code) {
        String address = normalize(email);
        User user = userRepository.findByEmail(address)
                .orElseThrow(() -> new IllegalArgumentException(OtpService.INVALID));
        otpService.verify(address, EmailOtp.Purpose.VERIFY_EMAIL, code);
        user.setEmailVerified(true);
        user = userRepository.save(user);
        return startSession(user);
    }

    /** Sends a new confirmation code. Says nothing about whether the address has an account. */
    public void resendVerificationCode(String email) {
        String address = normalize(email);
        User user = userRepository.findByEmail(address).orElse(null);
        if (user != null && !user.isEmailVerified() && !user.isBanned()) {
            otpService.issue(address, EmailOtp.Purpose.VERIFY_EMAIL);
        }
    }

    /** Sends a password-reset code. Says nothing about whether the address has an account. */
    public void sendPasswordResetCode(String email) {
        String address = normalize(email);
        User user = userRepository.findByEmail(address).orElse(null);
        if (user != null && !user.isBanned()) {
            otpService.issue(address, EmailOtp.Purpose.RESET_PASSWORD);
        }
    }

    public void resetPassword(String email, String code, String newPassword) {
        String address = normalize(email);
        if (newPassword == null || newPassword.length() < 8) {
            throw new IllegalArgumentException("New password must be at least 8 characters.");
        }
        checkPasswordLength(newPassword);
        User user = userRepository.findByEmail(address)
                .orElseThrow(() -> new IllegalArgumentException(OtpService.INVALID));
        otpService.verify(address, EmailOtp.Purpose.RESET_PASSWORD, code);
        user.setPassword(passwordEncoder.encode(newPassword));
        // Receiving the code proves they own the mailbox.
        user.setEmailVerified(true);
        userRepository.save(user);
    }

    @Transactional
    public User promoteToSeller(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found."));

        if (user.getRole() != Role.BUYER) {
            throw new IllegalArgumentException("Only a buyer account can start selling.");
        }

        user.setRole(Role.SELLER);
        return userRepository.save(user);
    }

    public User findByEmail(String email) {
        return userRepository.findByEmail(email).orElse(null);
    }

    public boolean emailExists(String email) {
        return userRepository.existsByEmail(email);
    }

    public LoginResponse login(String email, String rawPassword) {
        User existingUser = findByEmail(normalize(email));

        if (existingUser != null && passwordEncoder.matches(rawPassword, existingUser.getPassword())) {
            if (existingUser.isBanned()) {
                throw new RuntimeException("Your account has been suspended.");
            }
            if (verificationRequired && !existingUser.isEmailVerified()) {
                throw new EmailNotVerifiedException(existingUser.getEmail());
            }
            return startSession(existingUser);
        }
        throw new RuntimeException("Invalid email or password");
    }
    public List<UserResponse> getAllUsers() {
        return userRepository.findAll()
                .stream()
                .map(u -> new UserResponse(u.getId(), u.getFullName(), u.getEmail(), u.getRole(), u.isBanned()))
                .collect(java.util.stream.Collectors.toList());
    }

    public UserResponse setBanStatus(UUID id, boolean banned) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("User not found"));
        if (user.getRole() == Role.ADMIN) throw new IllegalArgumentException("Administrator suspension requires a separate account-security process.");
        user.setBanned(banned);
        User saved = userRepository.save(user);
        return new UserResponse(saved.getId(), saved.getFullName(), saved.getEmail(), saved.getRole(), saved.isBanned());
    }

    public UserResponse createAdmin(String fullName, String email, String password) {
        email = email.trim().toLowerCase(java.util.Locale.ROOT);
        System.out.println("Creating admin: " + email);

        if (userRepository.existsByEmail(email)) {
            throw new RuntimeException("Email already in use.");
        }

        User admin = new User();
        admin.setFullName(fullName);
        admin.setEmail(email);
        admin.setPassword(passwordEncoder.encode(password));
        admin.setRole(Role.ADMIN);

        User saved = userRepository.save(admin);
        System.out.println("Admin created: " + saved.getId());

        return new UserResponse(
                saved.getId(),
                saved.getFullName(),
                saved.getEmail(),
                saved.getRole(),
                saved.isBanned()
        );
    }
    public UserResponse updateProfile(String email, UpdateProfileRequest request) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("User not found"));

        if (request.getFullName() != null && !request.getFullName().isBlank()) {
            user.setFullName(request.getFullName());
        }

        if (request.getNewPassword() != null && !request.getNewPassword().isBlank()) {
            if (request.getCurrentPassword() == null ||
                    !passwordEncoder.matches(request.getCurrentPassword(), user.getPassword())) {
                throw new RuntimeException("Current password is incorrect.");
            }
            if (request.getNewPassword().length() < 8) {
                throw new RuntimeException("New password must be at least 8 characters.");
            }
            user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        }

        User saved = userRepository.save(user);
        return new UserResponse(saved.getId(), saved.getFullName(),
                saved.getEmail(), saved.getRole(), saved.isBanned());
    }
}