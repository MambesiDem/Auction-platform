package com.mambesi.action.seller;

import com.mambesi.action.user.User;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/orders")
public class SellerReviewController {

    private final SellerReviewService reviews;

    public SellerReviewController(SellerReviewService reviews) {
        this.reviews = reviews;
    }

    public record Body(int rating, String comment) {}

    /** The buyer reviews the store for one delivered order. */
    @PostMapping("/{orderId}/review")
    public SellerReviewService.ReviewView create(@PathVariable UUID orderId,
                                                 @RequestBody Body body,
                                                 Authentication authentication) {
        return reviews.create(orderId, (User) authentication.getPrincipal(), body.rating(), body.comment());
    }

    /** Ids of the orders this account has already reviewed. */
    @GetMapping("/reviewed")
    public List<UUID> reviewed(Authentication authentication) {
        return reviews.reviewedOrderIds((User) authentication.getPrincipal());
    }
}