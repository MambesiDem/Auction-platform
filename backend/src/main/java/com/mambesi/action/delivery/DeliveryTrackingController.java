package com.mambesi.action.delivery;

import com.mambesi.action.user.User;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/deliveries/{deliveryId}/location")
public class DeliveryTrackingController {

    public record Share(Double latitude, Double longitude, Double accuracy) {}

    private final DeliveryTrackingService tracking;

    public DeliveryTrackingController(DeliveryTrackingService tracking) {
        this.tracking = tracking;
    }

    @PostMapping
    public ResponseEntity<Void> share(@PathVariable UUID deliveryId, @RequestBody Share body, Authentication auth) {
        if (body == null || body.latitude() == null || body.longitude() == null) {
            throw new IllegalArgumentException("That is not a valid position.");
        }
        tracking.share(deliveryId, ((User) auth.getPrincipal()).getEmail(),
                body.latitude(), body.longitude(), body.accuracy());
        return ResponseEntity.noContent().build();
    }

    @GetMapping
    public DeliveryTrackingService.Location view(@PathVariable UUID deliveryId, Authentication auth) {
        boolean admin = auth.getAuthorities().stream().anyMatch(g -> "ADMIN".equals(g.getAuthority()));
        return tracking.view(deliveryId, ((User) auth.getPrincipal()).getEmail(), admin);
    }
}
