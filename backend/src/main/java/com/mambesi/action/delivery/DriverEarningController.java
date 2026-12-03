package com.mambesi.action.delivery;

import com.mambesi.action.user.User;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/deliveries/my-earnings")
public class DriverEarningController {

    private final DriverEarningService service;

    public DriverEarningController(DriverEarningService service) {
        this.service = service;
    }

    @GetMapping
    public DriverEarningService.Summary mine(Authentication authentication) {
        return service.summary((User) authentication.getPrincipal());
    }
}