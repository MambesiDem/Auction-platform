package com.mambesi.action.seller;

import com.mambesi.action.common.AppTime;
import com.mambesi.action.user.User;
import jakarta.persistence.*;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "seller_follows",
        uniqueConstraints = @UniqueConstraint(columnNames = {"seller_profile_id", "user_id"}))
public class SellerFollow {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "seller_profile_id", nullable = false)
    private SellerProfile sellerProfile;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        createdAt = AppTime.now();
    }

    public SellerFollow() {}

    public SellerFollow(SellerProfile sellerProfile, User user) {
        this.sellerProfile = sellerProfile;
        this.user = user;
    }

    public UUID getId() { return id; }
    public SellerProfile getSellerProfile() { return sellerProfile; }
    public User getUser() { return user; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
