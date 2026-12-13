package com.mambesi.action.payout;

import com.mambesi.action.user.User;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
public class PayoutDetailsController {

    private final PayoutDetailsService service;

    public PayoutDetailsController(PayoutDetailsService service) {
        this.service = service;
    }

    @GetMapping("/api/seller-profiles/{id}/payout-details")
    public PayoutDetailsService.SellerView mine(@PathVariable UUID id, Authentication auth) {
        return service.view((User) auth.getPrincipal(), id);
    }

    @PutMapping("/api/seller-profiles/{id}/payout-details")
    public PayoutDetailsService.SellerView save(@PathVariable UUID id,
                                                @RequestBody PayoutDetailsService.Input request,
                                                Authentication auth) {
        return service.save((User) auth.getPrincipal(), id, request);
    }

    @GetMapping("/api/admin/payout-details")
    public List<PayoutDetailsService.AdminView> all() {
        return service.adminList();
    }
}
