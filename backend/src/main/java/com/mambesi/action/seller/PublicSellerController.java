package com.mambesi.action.seller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/public/sellers")
public class PublicSellerController {

    private final PublicSellerService service;
    private final SellerReviewService reviews;

    public PublicSellerController(PublicSellerService service, SellerReviewService reviews) {
        this.service = service;
        this.reviews = reviews;
    }

    /** The Stores directory: GET /api/public/sellers?q=&page=&size= */
    @GetMapping
    public PublicSellerService.Directory directory(
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "24") int size) {
        return service.search(q, page, size);
    }

    @GetMapping("/{slug}")
    public PublicSellerService.Card card(@PathVariable String slug) {
        return service.bySlug(slug);
    }

    /** A store's reviews, newest first. */
    @GetMapping("/{slug}/reviews")
    public SellerReviewService.ReviewPage reviews(
            @PathVariable String slug,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return reviews.list(slug, page, size);
    }
}