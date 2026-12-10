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

    public UserController(UserService userService, SellerProfileService sellerProfiles) {
        this.userService = userService;
        this.sellerProfiles = sellerProfiles;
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

        return toResponse(savedUser);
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