package com.mambesi.action.seller;

import com.mambesi.action.order.Order;
import com.mambesi.action.order.OrderRepository;
import com.mambesi.action.order.OrderStatus;
import com.mambesi.action.user.User;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Buyer reviews of a store. Only the buyer of a delivered order can review, once per order.
 */
@Service
public class SellerReviewService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final int MAX_COMMENT = 1000;

    /** What the public sees. The buyer is shown as first name and last initial only. */
    public record ReviewView(UUID id, int rating, String comment, String buyerName, LocalDateTime createdAt) {}

    public record ReviewPage(List<ReviewView> items, int page, int size, long total, boolean hasMore) {}

    private final SellerReviewRepository reviews;
    private final SellerProfileRepository profiles;
    private final OrderRepository orders;

    public SellerReviewService(SellerReviewRepository reviews,
                               SellerProfileRepository profiles,
                               OrderRepository orders) {
        this.reviews = reviews;
        this.profiles = profiles;
        this.orders = orders;
    }

    @Transactional
    public ReviewView create(UUID orderId, User buyer, int rating, String comment) {
        Order order = orders.findById(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Order not found."));

        if (!order.getBuyer().getId().equals(buyer.getId())) {
            throw new SecurityException("Only this order's buyer can review the seller.");
        }

        // DELIVERED, and COMPLETED once the payout is recorded. A review is still welcome then.
        if (order.getStatus() != OrderStatus.DELIVERED && order.getStatus() != OrderStatus.COMPLETED) {
            throw new IllegalArgumentException("You can review a seller once the order is delivered.");
        }

        SellerProfile profile = order.getSellerProfile();
        if (profile == null) {
            throw new IllegalArgumentException("This order has no store to review.");
        }

        if (order.getSeller() != null && order.getSeller().getId().equals(buyer.getId())) {
            throw new IllegalArgumentException("You cannot review your own store.");
        }

        if (rating < 1 || rating > 5) {
            throw new IllegalArgumentException("Choose a rating from 1 to 5 stars.");
        }

        String cleaned = comment == null ? null : comment.trim();
        if (cleaned != null && cleaned.isEmpty()) {
            cleaned = null;
        }
        if (cleaned != null && cleaned.length() > MAX_COMMENT) {
            throw new IllegalArgumentException("Keep the review within " + MAX_COMMENT + " characters.");
        }

        if (reviews.existsByOrderId(orderId)) {
            throw new IllegalArgumentException("You have already reviewed this order.");
        }

        SellerReview review = new SellerReview();
        review.setSellerProfile(profile);
        review.setOrder(order);
        review.setBuyer(buyer);
        review.setRating(rating);
        review.setComment(cleaned);

        return view(reviews.save(review));
    }

    @Transactional(readOnly = true)
    public ReviewPage list(String slug, int page, int size) {
        SellerProfile profile = profiles.findBySlugAndStatus(slug, SellerProfile.Status.ACTIVE)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Seller not found"));

        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        int safePage = Math.max(page, 0);

        var result = reviews.findBySellerProfileId(
                profile.getId(),
                PageRequest.of(safePage, safeSize,
                        Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id"))));

        List<ReviewView> items = result.getContent().stream().map(this::view).toList();
        return new ReviewPage(items, safePage, safeSize, result.getTotalElements(), result.hasNext());
    }

    @Transactional(readOnly = true)
    public List<UUID> reviewedOrderIds(User buyer) {
        return reviews.findReviewedOrderIds(buyer.getId());
    }

    private ReviewView view(SellerReview r) {
        return new ReviewView(r.getId(), r.getRating(), r.getComment(),
                displayName(r.getBuyer().getFullName()), r.getCreatedAt());
    }

    // "Thandi Mokoena" becomes "Thandi M."
    private static String displayName(String fullName) {
        if (fullName == null || fullName.isBlank()) {
            return "Buyer";
        }
        String[] parts = fullName.trim().split("\\s+");
        if (parts.length == 1) {
            return parts[0];
        }
        return parts[0] + " " + Character.toUpperCase(parts[parts.length - 1].charAt(0)) + ".";
    }
}