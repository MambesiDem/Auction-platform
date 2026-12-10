package com.mambesi.action.order;

import com.mambesi.action.delivery.DeliveryAddressService;
import com.mambesi.action.delivery.DeliveryService;
import com.mambesi.action.location.Addresses;
import com.mambesi.action.user.User;
import jakarta.validation.constraints.NotNull;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/orders")
public class OrderAddressController {

    public record AddressChoice(@NotNull UUID userAddressId) {}
    public record LocationChoice(@NotNull UUID locationId) {}

    private final DeliveryAddressService addresses;
    private final DeliveryService deliveries;

    public OrderAddressController(DeliveryAddressService addresses, DeliveryService deliveries) {
        this.addresses = addresses;
        this.deliveries = deliveries;
    }

    @PutMapping("/{id}/dropoff-address")
    public Addresses.View setDropoff(@PathVariable UUID id,
                                     @RequestBody AddressChoice body,
                                     Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        return addresses.setDropoff(user, id, body.userAddressId());
    }

    @Transactional
    @PutMapping("/{id}/pickup-location")
    public void setPickup(@PathVariable UUID id,
                          @RequestBody LocationChoice body,
                          Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        deliveries.requireFulfiller(addresses.order(id), user.getEmail());
        addresses.setPickup(id, body.locationId());
    }
}