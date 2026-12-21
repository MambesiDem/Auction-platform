package com.mambesi.action.receiving;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.util.UUID;

/** One product on a receipt. The cost is optional and is kept for the finances step later. */
@Entity
@Table(name = "stock_receipt_lines")
public class StockReceiptLine {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "receipt_id", nullable = false, updatable = false)
    private StockReceipt receipt;

    @Column(name = "product_listing_id", nullable = false, updatable = false)
    private UUID productListingId;

    @Column(nullable = false, length = 200, updatable = false)
    private String title;

    @Column(nullable = false, updatable = false)
    private int quantity;

    @Column(name = "unit_cost", precision = 19, scale = 2, updatable = false)
    private BigDecimal unitCost;

    protected StockReceiptLine() {}

    public StockReceiptLine(UUID productListingId, String title, int quantity, BigDecimal unitCost) {
        this.productListingId = productListingId;
        this.title = title;
        this.quantity = quantity;
        this.unitCost = unitCost;
    }

    void setReceipt(StockReceipt receipt) { this.receipt = receipt; }

    public UUID getId() { return id; }
    public UUID getProductListingId() { return productListingId; }
    public String getTitle() { return title; }
    public int getQuantity() { return quantity; }
    public BigDecimal getUnitCost() { return unitCost; }
}
