package com.mambesi.action.user;

import com.mambesi.action.user.dto.LoginRequest;
import com.mambesi.action.user.dto.LoginResponse;
import com.mambesi.action.user.dto.UserRequest;
import com.mambesi.action.user.dto.UserResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import com.mambesi.action.seller.SellerProfile;
import com.mambesi.action.seller.SellerProfileService;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService userService;
    private final SellerProfileService sellerProfiles;
    private final GoogleTokenVerifier google;

    public UserController(UserService userService,
                          SellerProfileService sellerProfiles,
                          GoogleTokenVerifier google) {
        this.userService = userService;
        this.sellerProfiles = sellerProfiles;
        this.google = google;
    }

    private record SellerDetails(SellerProfile.Type type, String businessName) {}

    // The same checks apply at sign-up and when a buyer starts selling later.
    private SellerDetails sellerDetails(String rawType, String rawName) {
        SellerProfile.Type type = sellerProfiles.parseType(rawType);
        String businessName = rawName == null ? null : rawName.trim();

        if (type != SellerProfile.Type.INDIVIDUAL
                && (businessName == null || businessName.length() < 2)) {
            throw new IllegalArgumentException("Enter your business or trading name.");
        }

        return new SellerDetails(
                type,
                type == SellerProfile.Type.INDIVIDUAL ? null : businessName
        );
    }

    @PostMapping("/register")
    public UserResponse register(@Valid @RequestBody UserRequest request) {
        // Check the seller details first, so a bad request leaves no half-created account.
        SellerDetails seller = request.getRole() == Role.SELLER
                ? sellerDetails(request.getSellerType(), request.getBusinessName())
                : null;

        User user = new User();
        user.setFullName(request.getFullName());
        user.setEmail(request.getEmail());
        user.setPassword(request.getPassword());
        user.setRole(request.getRole());

        User savedUser = userService.registerUser(user);

        if (seller != null) {
            sellerProfiles.ensureProfile(savedUser, seller.type(), seller.businessName());
        }

        // In production the new account must confirm its email before it can sign in.
        boolean needsCode = userService.needsVerification(savedUser);
        if (needsCode) {
            userService.sendVerificationCode(savedUser);
        }

        return toResponse(savedUser).withVerificationRequired(needsCode);
    }

    public record VerifyEmailRequest(@jakarta.validation.constraints.NotBlank String email,
                                     @jakarta.validation.constraints.NotBlank String code) {}

    public record EmailOnlyRequest(@jakarta.validation.constraints.NotBlank String email) {}

    public record ResetPasswordRequest(@jakarta.validation.constraints.NotBlank String email,
                                       @jakarta.validation.constraints.NotBlank String code,
                                       @jakarta.validation.constraints.NotBlank String newPassword) {}

    public record GoogleRequest(@jakarta.validation.constraints.NotBlank String credential,
                                Role role,
                                String sellerType,
                                @Size(max = 150) String businessName) {}

    // Confirms the email with the emailed code and signs the person in.
    @PostMapping("/verify-email")
    public LoginResponse verifyEmail(@Valid @RequestBody VerifyEmailRequest request) {
        return userService.verifyEmail(request.email(), request.code());
    }

    // The reply is the same whether or not the address has an account.
    @PostMapping("/resend-code")
    public java.util.Map<String, String> resendCode(@Valid @RequestBody EmailOnlyRequest request) {
        userService.resendVerificationCode(request.email());
        return java.util.Map.of("message", "If that address needs confirming, a new code is on its way.");
    }

    @PostMapping("/forgot-password")
    public java.util.Map<String, String> forgotPassword(@Valid @RequestBody EmailOnlyRequest request) {
        userService.sendPasswordResetCode(request.email());
        return java.util.Map.of("message", "If that address has an account, a reset code is on its way.");
    }

    @PostMapping("/reset-password")
    public java.util.Map<String, String> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        userService.resetPassword(request.email(), request.code(), request.newPassword());
        return java.util.Map.of("message", "Your password has been changed. You can sign in now.");
    }

    // "Continue with Google": Google has already confirmed the email, so no code is needed.
    // An existing account signs in. A new one is created (a buyer unless a role is sent).
    @PostMapping("/google")
    public LoginResponse googleSignIn(@Valid @RequestBody GoogleRequest request) {
        GoogleTokenVerifier.Profile profile = google.verify(request.credential());

        User existing = userService.findByEmail(profile.email());
        if (existing != null) {
            return userService.signInWithGoogle(existing);
        }

        Role role = request.role() == null ? Role.BUYER : request.role();
        SellerDetails seller = role == Role.SELLER
                ? sellerDetails(request.sellerType(), request.businessName())
                : null;

        User user = new User();
        user.setEmail(profile.email());
        user.setFullName(profile.name() == null || profile.name().isBlank()
                ? profile.email().substring(0, profile.email().indexOf('@'))
                : profile.name());
        user.setRole(role);

        User saved = userService.registerGoogleUser(user);
        if (seller != null) {
            sellerProfiles.ensureProfile(saved, seller.type(), seller.businessName());
        }
        return userService.startSession(saved);
    }

    public record StartSellingRequest(
            String sellerType,
            @Size(max = 150) String businessName
    ) {}

    // A buyer opens a seller profile. The account becomes a seller and keeps shopping access.
    @Transactional
    @PostMapping("/me/start-selling")
    public UserResponse startSelling(@Valid @RequestBody StartSellingRequest request) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        User current = (User) auth.getPrincipal();

        SellerDetails seller = sellerDetails(request.sellerType(), request.businessName());

        User promoted = userService.promoteToSeller(current.getId());
        sellerProfiles.ensureProfile(promoted, seller.type(), seller.businessName());

        return toResponse(promoted);
    }

    @PostMapping("/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest request) {
        return userService.login(request.getEmail(), request.getPassword());// returns LoginResponse
    }

    @GetMapping("/me")
    public UserResponse getMe() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        User user = (User) auth.getPrincipal();
        return toResponse(user);
    }
    @PutMapping("/{id}/ban")
    public UserResponse banUser(@PathVariable UUID id) {
        return userService.setBanStatus(id, true);
    }

    @PutMapping("/{id}/unban")
    public UserResponse unbanUser(@PathVariable UUID id) {
        return userService.setBanStatus(id, false);
    }
    @GetMapping
    public List<UserResponse> getAllUsers() {
        return userService.getAllUsers();
    }
    public record AdminRequest(@jakarta.validation.constraints.NotBlank String fullName,
                               @jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Email String email,
                               @jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(min=8) String password) {}
    @PostMapping("/create-admin")
    public UserResponse createAdmin(@Valid @RequestBody AdminRequest request) {
        return userService.createAdmin(
                request.fullName(),
                request.email(),
                request.password()
        );
    }
    @PutMapping("/me")
    public UserResponse updateProfile(@RequestBody UpdateProfileRequest request) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        User user = (User) auth.getPrincipal();
        return userService.updateProfile(user.getEmail(), request);
    }

    private UserResponse toResponse(User user) {
        return new UserResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getRole(),
                user.isBanned()
        );
    }
}