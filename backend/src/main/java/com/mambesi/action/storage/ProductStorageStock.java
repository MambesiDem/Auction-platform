package com.mambesi.action.storage;

import com.mambesi.action.listing.ProductListing;
import jakarta.persistence.*;

import java.util.UUID;

/** How many units of one product sit in one storage area. They cannot be sold from here. */
@Entity
@Table(name = "product_storage_stock",
        uniqueConstraints = @UniqueConstraint(columnNames = {"product_listing_id", "storage_area_id"}))
public class ProductStorageStock {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_listing_id", nullable = false, updatable = false)
    private ProductListing productListing;

    @Column(name = "storage_area_id", nullable = false, updatable = false)
    private UUID storageAreaId;

    @Column(nullable = false)
    private int quantity;

    protected ProductStorageStock() {}

    public ProductStorageStock(ProductListing listing, UUID storageAreaId) {
        this.productListing = listing;
        this.storageAreaId = storageAreaId;
    }

    public UUID getId() { return id; }
    public ProductListing getProductListing() { return productListing; }
    public UUID getStorageAreaId() { return storageAreaId; }
    public int getQuantity() { return quantity; }
    public void setQuantity(int quantity) { this.quantity = quantity; }
}
