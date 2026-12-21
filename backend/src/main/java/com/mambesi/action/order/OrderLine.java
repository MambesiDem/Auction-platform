package com.mambesi.action.order;

import com.mambesi.action.listing.ProductListing;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.util.UUID;

/** One item on a multi-item order. The title and price are copied when the order is made. */
@Entity
@Table(name = "order_lines")
public class OrderLine {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_id", nullable = false)
    private Order order;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_listing_id", nullable = false)
    private ProductListing productListing;

    @Column(nullable = false)
    private int position;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal unitPrice;

    @Column(nullable = false)
    private int quantity;

    protected OrderLine() {}

    public OrderLine(ProductListing listing, int position, int quantity) {
        this.productListing = listing;
        this.position = position;
        this.title = listing.getTitle();
        this.unitPrice = listing.getUnitPrice();
        this.quantity = quantity;
    }

    public UUID getId() { return id; }
    public Order getOrder() { return order; }
    void setOrder(Order order) { this.order = order; }
    public ProductListing getProductListing() { return productListing; }
    public int getPosition() { return position; }
    public String getTitle() { return title; }
    public BigDecimal getUnitPrice() { return unitPrice; }
    public int getQuantity() { return quantity; }
}
