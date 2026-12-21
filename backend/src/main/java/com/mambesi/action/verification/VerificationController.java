package com.mambesi.action.verification;

import com.mambesi.action.user.User;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
public class VerificationController {

    public record ReviewRequest(boolean approve, String note) {}

    private final VerificationService service;

    public VerificationController(VerificationService service) { this.service = service; }

    @GetMapping("/api/seller-profiles/{id}/verification")
    public VerificationService.SellerView mine(@PathVariable UUID id, Authentication a) {
        return service.mine((User) a.getPrincipal(), id);
    }

    @PostMapping("/api/seller-profiles/{id}/verification")
    public VerificationService.SellerView submit(@PathVariable UUID id,
                                                 @RequestBody VerificationService.Input in, Authentication a) {
        return service.submit((User) a.getPrincipal(), id, in);
    }

    @GetMapping("/api/admin/verification-requests")
    public List<VerificationService.AdminView> pending() { return service.pending(); }

    @PutMapping("/api/admin/verification-requests/{id}")
    public void review(@PathVariable UUID id, @RequestBody ReviewRequest r, Authentication a) {
        service.review((User) a.getPrincipal(), id, r.approve(), r.note());
    }
}
