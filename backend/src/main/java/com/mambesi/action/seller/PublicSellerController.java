package com.mambesi.action.seller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/public/sellers")
public class PublicSellerController {

    private final PublicSellerService service;

    public PublicSellerController(PublicSellerService service) {
        this.service = service;
    }

    @GetMapping("/{slug}")
    public PublicSellerService.Card card(@PathVariable String slug) {
        return service.bySlug(slug);
    }
}