package com.mambesi.action.listing;

import com.mambesi.action.common.AppTime;
import jakarta.persistence.*;

import java.time.LocalDateTime;
import java.util.UUID;

/** One line in a listing's stock history. Written once, never changed. */
@Entity
@Table(name = "stock_movements")
public class StockMovement {

    public enum Reason {
        INITIAL, RESTOCK, SOLD_IN_STORE, DAMAGED, CORRECTION, STOCKTAKE,
        ONLINE_SALE, RESERVATION_RELEASED, TRANSFER_IN, TRANSFER_OUT,
        AUCTION_COMMIT, AUCTION_RELEASED,
        MOVED_TO_SELLABLE, MOVED_TO_STORAGE
    }

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_listing_id", nullable = false, updatable = false)
    private ProductListing productListing;

    // Null means stock that is not in any branch yet.
    @Column(name = "branch_id", updatable = false)
    private UUID branchId;

    @Column(nullable = false, updatable = false)
    private int delta;

    // Stock at that branch after this change.
    @Column(name = "quantity_after", nullable = false, updatable = false)
    private int quantityAfter;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30, updatable = false)
    private Reason reason;

    @Column(length = 500, updatable = false)
    private String note;

    @Column(name = "actor_email", nullable = false, updatable = false)
    private String actorEmail;

    @Column(name = "order_id", updatable = false)
    private UUID orderId;

    // Set when a unit was set aside for an auction, or given back from one.
    @Column(name = "auction_id", updatable = false)
    private UUID auctionId;

    // Set when this change came from receiving stock or from reversing a receipt.
    @Column(name = "receipt_id", updatable = false)
    private UUID receiptId;

    // Set when this change came from an in-person sale or from voiding one.
    @Column(name = "sale_id", updatable = false)
    private UUID saleId;

    // Set when this change happened inside a storage area. Then branchId is that area's branch.
    @Column(name = "storage_area_id", updatable = false)
    private UUID storageAreaId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    protected StockMovement() {}

    public StockMovement(ProductListing listing, UUID branchId, int delta, int quantityAfter,
                         Reason reason, String note, String actorEmail, UUID orderId) {
        this.productListing = listing;
        this.branchId = branchId;
        this.delta = delta;
        this.quantityAfter = quantityAfter;
        this.reason = reason;
        this.note = note;
        this.actorEmail = actorEmail;
        this.orderId = orderId;
    }

    public StockMovement(ProductListing listing, UUID branchId, int delta, int quantityAfter,
                         Reason reason, String note, String actorEmail, UUID orderId, UUID saleId) {
        this(listing, branchId, delta, quantityAfter, reason, note, actorEmail, orderId);
        this.saleId = saleId;
    }

    public StockMovement(ProductListing listing, UUID branchId, int delta, int quantityAfter,
                         Reason reason, String note, String actorEmail, UUID orderId,
                         UUID saleId, UUID receiptId) {
        this(listing, branchId, delta, quantityAfter, reason, note, actorEmail, orderId, saleId);
        this.receiptId = receiptId;
    }

    public StockMovement(ProductListing listing, UUID branchId, int delta, int quantityAfter,
                         Reason reason, String note, String actorEmail, UUID orderId,
                         UUID saleId, UUID receiptId, UUID auctionId) {
        this(listing, branchId, delta, quantityAfter, reason, note, actorEmail, orderId, saleId, receiptId);
        this.auctionId = auctionId;
    }

    /** Marks a new line as a change inside a storage area. Call before saving. */
    public StockMovement inArea(UUID areaId) {
        this.storageAreaId = areaId;
        return this;
    }

    @PrePersist
    protected void onCreate() {
        createdAt = AppTime.now();
    }

    public UUID getId() { return id; }
    public ProductListing getProductListing() { return productListing; }
    public UUID getBranchId() { return branchId; }
    public int getDelta() { return delta; }
    public int getQuantityAfter() { return quantityAfter; }
    public Reason getReason() { return reason; }
    public String getNote() { return note; }
    public String getActorEmail() { return actorEmail; }
    public UUID getOrderId() { return orderId; }
    public UUID getSaleId() { return saleId; }
    public UUID getReceiptId() { return receiptId; }
    public UUID getAuctionId() { return auctionId; }
    public UUID getStorageAreaId() { return storageAreaId; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}