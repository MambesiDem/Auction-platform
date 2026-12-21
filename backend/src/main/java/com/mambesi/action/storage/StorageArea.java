package com.mambesi.action.storage;

import com.mambesi.action.common.AppTime;
import jakarta.persistence.*;

import java.time.LocalDateTime;
import java.util.UUID;

/** A place inside one branch where stock is kept, such as the back room or a warehouse. */
@Entity
@Table(name = "storage_areas")
public class StorageArea {

    public enum Status { ACTIVE, ARCHIVED }

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "seller_profile_id", nullable = false, updatable = false)
    private UUID sellerProfileId;

    @Column(name = "branch_id", nullable = false, updatable = false)
    private UUID branchId;

    @Column(nullable = false, length = 60)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status = Status.ACTIVE;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    protected StorageArea() {}

    public StorageArea(UUID sellerProfileId, UUID branchId, String name) {
        this.sellerProfileId = sellerProfileId;
        this.branchId = branchId;
        this.name = name;
    }

    @PrePersist
    protected void onCreate() {
        createdAt = AppTime.now();
    }

    public UUID getId() { return id; }
    public UUID getSellerProfileId() { return sellerProfileId; }
    public UUID getBranchId() { return branchId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public Status getStatus() { return status; }
    public void setStatus(Status status) { this.status = status; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
