package com.mambesi.action.seller;

import com.mambesi.action.user.User;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/seller-profiles")
public class SellerProfileController {

    public record UpdateRequest(
            @NotBlank @Size(min = 2, max = 150) String displayName,
            @NotBlank String sellerType,
            @Size(max = 120) String tagline,
            @Size(max = 1000) String about,
            @Size(max = 2000) String logoUrl
    ) {}

    private final SellerProfileService service;

    public SellerProfileController(SellerProfileService service, SellerAccess access) {
        this.service = service;
        this.access = access;
    }

    public record ActiveRequest(@jakarta.validation.constraints.NotNull UUID profileId) {}

    public record ActiveView(UUID profileId) {}

    private final SellerAccess access;

    @GetMapping("/active")
    public ActiveView active(Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        // A new seller has no store until the first visit creates one.
        service.mine(user);
        return new ActiveView(access.activeProfileId(user).orElse(null));
    }

    @PutMapping("/active")
    public ActiveView switchStore(@Valid @RequestBody ActiveRequest request, Authentication authentication) {
        return new ActiveView(access.setActiveProfile((User) authentication.getPrincipal(), request.profileId()));
    }

    @GetMapping("/mine")
    public List<SellerProfileService.ProfileView> mine(Authentication authentication) {
        return service.mine((User) authentication.getPrincipal());
    }

    @PutMapping("/{id}")
    public SellerProfileService.ProfileView update(@PathVariable UUID id,
                                                   @Valid @RequestBody UpdateRequest request,
                                                   Authentication authentication) {
        return service.update(
                (User) authentication.getPrincipal(),
                id,
                request.displayName(),
                request.sellerType(),
                request.tagline(),
                request.about(),
                request.logoUrl()
        );
    }
}