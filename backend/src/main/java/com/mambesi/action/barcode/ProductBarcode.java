package com.mambesi.action.barcode;

import com.mambesi.action.common.AppTime;
import jakarta.persistence.*;

import java.time.LocalDateTime;
import java.util.UUID;

/** A code that identifies one product in one seller's catalogue. */
@Entity
@Table(name = "product_barcodes")
public class ProductBarcode {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "seller_profile_id", nullable = false, updatable = false)
    private UUID sellerProfileId;

    @Column(name = "product_listing_id", nullable = false, updatable = false)
    private UUID productListingId;

    @Column(nullable = false, updatable = false, length = 48)
    private String code;

    @Column(nullable = false, updatable = false)
    private boolean internal;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    protected ProductBarcode() {}

    public ProductBarcode(UUID sellerProfileId, UUID productListingId, String code, boolean internal) {
        this.sellerProfileId = sellerProfileId;
        this.productListingId = productListingId;
        this.code = code;
        this.internal = internal;
    }

    @PrePersist
    protected void onCreate() {
        createdAt = AppTime.now();
    }

    public UUID getId() { return id; }
    public UUID getSellerProfileId() { return sellerProfileId; }
    public UUID getProductListingId() { return productListingId; }
    public String getCode() { return code; }
    public boolean isInternal() { return internal; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
