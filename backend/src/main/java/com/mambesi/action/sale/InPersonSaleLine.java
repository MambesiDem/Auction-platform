package com.mambesi.action.sale;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.util.UUID;

/** One product on a sale. The title and price are copied so later edits do not change the record. */
@Entity
@Table(name = "in_person_sale_lines")
public class InPersonSaleLine {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sale_id", nullable = false, updatable = false)
    private InPersonSale sale;

    @Column(name = "product_listing_id", nullable = false, updatable = false)
    private UUID productListingId;

    @Column(nullable = false, length = 200, updatable = false)
    private String title;

    @Column(name = "unit_price", nullable = false, precision = 19, scale = 2, updatable = false)
    private BigDecimal unitPrice;

    @Column(nullable = false, updatable = false)
    private int quantity;

    @Column(name = "line_total", nullable = false, precision = 19, scale = 2, updatable = false)
    private BigDecimal lineTotal;

    protected InPersonSaleLine() {}

    public InPersonSaleLine(UUID productListingId, String title, BigDecimal unitPrice, int quantity) {
        this.productListingId = productListingId;
        this.title = title;
        this.unitPrice = unitPrice;
        this.quantity = quantity;
        this.lineTotal = unitPrice.multiply(BigDecimal.valueOf(quantity));
    }

    void setSale(InPersonSale sale) { this.sale = sale; }

    public UUID getId() { return id; }
    public InPersonSale getSale() { return sale; }
    public UUID getProductListingId() { return productListingId; }
    public String getTitle() { return title; }
    public BigDecimal getUnitPrice() { return unitPrice; }
    public int getQuantity() { return quantity; }
    public BigDecimal getLineTotal() { return lineTotal; }
}
