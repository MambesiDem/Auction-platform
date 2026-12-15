package com.mambesi.action.seller;

import com.mambesi.action.user.User;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/** The team page: the owner adds people to the store, changes their role or removes them. */
@RestController
@RequestMapping("/api/seller-profiles/{profileId}/team")
public class SellerTeamController {

    public record AddRequest(@NotBlank String email, @NotBlank String role) {}

    public record RoleRequest(@NotBlank String role) {}

    private final SellerTeamService team;

    public SellerTeamController(SellerTeamService team) {
        this.team = team;
    }

    @GetMapping
    public List<SellerTeamService.MemberView> list(@PathVariable UUID profileId, Authentication authentication) {
        return team.list((User) authentication.getPrincipal(), profileId);
    }

    @PostMapping
    public List<SellerTeamService.MemberView> add(@PathVariable UUID profileId,
                                                  @Valid @RequestBody AddRequest request,
                                                  Authentication authentication) {
        return team.add((User) authentication.getPrincipal(), profileId, request.email(), request.role());
    }

    @PutMapping("/{memberId}")
    public List<SellerTeamService.MemberView> changeRole(@PathVariable UUID profileId,
                                                         @PathVariable UUID memberId,
                                                         @Valid @RequestBody RoleRequest request,
                                                         Authentication authentication) {
        return team.changeRole((User) authentication.getPrincipal(), profileId, memberId, request.role());
    }

    @DeleteMapping("/{memberId}")
    public List<SellerTeamService.MemberView> remove(@PathVariable UUID profileId,
                                                     @PathVariable UUID memberId,
                                                     Authentication authentication) {
        return team.remove((User) authentication.getPrincipal(), profileId, memberId);
    }
}
