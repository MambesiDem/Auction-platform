package com.mambesi.action.seller;

import com.mambesi.action.common.AppTime;
import jakarta.persistence.*;

import java.time.LocalDateTime;
import java.util.UUID;

/** Which store a user is working in right now, for people who belong to more than one. */
@Entity
@Table(name = "active_seller_stores")
public class ActiveSellerStore {

    @Id
    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "seller_profile_id", nullable = false)
    private UUID sellerProfileId;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    protected ActiveSellerStore() {}

    public ActiveSellerStore(UUID userId, UUID sellerProfileId) {
        this.userId = userId;
        this.sellerProfileId = sellerProfileId;
        this.updatedAt = AppTime.now();
    }

    public UUID getUserId() { return userId; }
    public UUID getSellerProfileId() { return sellerProfileId; }

    public void setSellerProfileId(UUID id) {
        this.sellerProfileId = id;
        this.updatedAt = AppTime.now();
    }
}
