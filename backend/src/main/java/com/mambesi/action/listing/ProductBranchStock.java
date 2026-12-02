package com.mambesi.action.listing;

import jakarta.persistence.*;

import java.util.UUID;

/** How many units of one listing sit in one branch. */
@Entity
@Table(name = "product_branch_stock",
        uniqueConstraints = @UniqueConstraint(columnNames = {"product_listing_id", "branch_id"}))
public class ProductBranchStock {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_listing_id", nullable = false, updatable = false)
    private ProductListing productListing;

    @Column(name = "branch_id", nullable = false, updatable = false)
    private UUID branchId;

    @Column(nullable = false)
    private int quantity;

    protected ProductBranchStock() {}

    public ProductBranchStock(ProductListing listing, UUID branchId) {
        this.productListing = listing;
        this.branchId = branchId;
    }

    public UUID getId() { return id; }
    public ProductListing getProductListing() { return productListing; }
    public UUID getBranchId() { return branchId; }
    public int getQuantity() { return quantity; }
    public void setQuantity(int quantity) { this.quantity = quantity; }
}