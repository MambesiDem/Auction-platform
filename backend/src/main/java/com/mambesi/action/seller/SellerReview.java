package com.mambesi.action.seller;

import com.mambesi.action.common.AppTime;
import com.mambesi.action.order.Order;
import com.mambesi.action.user.User;
import jakarta.persistence.*;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "seller_reviews")
public class SellerReview {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "seller_profile_id", nullable = false)
    private SellerProfile sellerProfile;

    // One review per order.
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_id", nullable = false, unique = true)
    private Order order;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "buyer_id", nullable = false)
    private User buyer;

    @Column(nullable = false)
    private int rating;

    @Column(length = 1000)
    private String comment;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        createdAt = AppTime.now();
    }

    public SellerReview() {}

    public UUID getId() { return id; }
    public SellerProfile getSellerProfile() { return sellerProfile; }
    public void setSellerProfile(SellerProfile v) { this.sellerProfile = v; }
    public Order getOrder() { return order; }
    public void setOrder(Order v) { this.order = v; }
    public User getBuyer() { return buyer; }
    public void setBuyer(User v) { this.buyer = v; }
    public int getRating() { return rating; }
    public void setRating(int v) { this.rating = v; }
    public String getComment() { return comment; }
    public void setComment(String v) { this.comment = v; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}