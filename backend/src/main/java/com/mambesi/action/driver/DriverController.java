package com.mambesi.action.driver;

import com.mambesi.action.user.User;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
public class DriverController {

    private final DriverService service;

    public DriverController(DriverService service) {
        this.service = service;
    }

    @GetMapping("/api/driver/profile")
    public DriverService.View mine(Authentication auth) {
        return service.view((User) auth.getPrincipal());
    }

    @PutMapping("/api/driver/profile")
    public DriverService.View save(@RequestBody DriverService.ProfileInput request, Authentication auth) {
        return service.saveProfile((User) auth.getPrincipal(), request);
    }

    @PutMapping("/api/driver/payout-details")
    public DriverService.View savePayout(@RequestBody DriverService.PayoutInput request, Authentication auth) {
        return service.savePayout((User) auth.getPrincipal(), request);
    }

    @GetMapping("/api/admin/drivers")
    public List<DriverService.AdminView> all(@RequestParam(required = false) String status) {
        return service.adminList(status);
    }

    @PutMapping("/api/admin/drivers/{id}/decision")
    public DriverService.AdminView decide(@PathVariable UUID id,
                                          @RequestBody DriverService.Decision request,
                                          Authentication auth) {
        return service.decide(id, request, ((User) auth.getPrincipal()).getEmail());
    }
}
