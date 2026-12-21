package com.mambesi.action.receiving;

import com.mambesi.action.common.AppTime;
import jakarta.persistence.*;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** A record of stock coming in: from a supplier, a return, or another source. */
@Entity
@Table(name = "stock_receipts")
public class StockReceipt {

    public enum Status { RECEIVED, REVERSED }

    public enum Source { SUPPLIER, RETURN, OTHER }

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "seller_id", nullable = false, updatable = false)
    private UUID sellerId;

    @Column(name = "seller_profile_id", updatable = false)
    private UUID sellerProfileId;

    @Column(name = "branch_id", updatable = false)
    private UUID branchId;

    // Set when the stock went into a storage area instead of the sellable stock.
    @Column(name = "storage_area_id", updatable = false)
    private UUID storageAreaId;

    @Column(name = "receipt_seq", nullable = false, updatable = false)
    private int receiptSeq;

    @Column(name = "receipt_number", nullable = false, length = 30, updatable = false)
    private String receiptNumber;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20, updatable = false)
    private Source source;

    @Column(name = "supplier_name", length = 150, updatable = false)
    private String supplierName;

    // The supplier's invoice or delivery note number.
    @Column(length = 100, updatable = false)
    private String reference;

    @Column(length = 500, updatable = false)
    private String note;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status = Status.RECEIVED;

    @Column(name = "request_key", nullable = false, length = 64, updatable = false)
    private String requestKey;

    @Column(name = "received_by_id", nullable = false, updatable = false)
    private UUID receivedById;

    @Column(name = "received_by", nullable = false, updatable = false)
    private String receivedBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "reversed_at")
    private LocalDateTime reversedAt;

    @Column(name = "reverse_reason", length = 500)
    private String reverseReason;

    @Column(name = "reversed_by")
    private String reversedBy;

    @OneToMany(mappedBy = "receipt", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("title ASC")
    private List<StockReceiptLine> lines = new ArrayList<>();

    @PrePersist
    protected void onCreate() {
        createdAt = AppTime.now();
    }

    public void addLine(StockReceiptLine line) {
        line.setReceipt(this);
        lines.add(line);
    }

    public void markReversed(String reason, String actor) {
        this.status = Status.REVERSED;
        this.reversedAt = AppTime.now();
        this.reverseReason = reason;
        this.reversedBy = actor;
    }

    public UUID getId() { return id; }
    public UUID getSellerId() { return sellerId; }
    public void setSellerId(UUID v) { this.sellerId = v; }
    public UUID getSellerProfileId() { return sellerProfileId; }
    public void setSellerProfileId(UUID v) { this.sellerProfileId = v; }
    public UUID getBranchId() { return branchId; }
    public void setBranchId(UUID v) { this.branchId = v; }
    public UUID getStorageAreaId() { return storageAreaId; }
    public void setStorageAreaId(UUID v) { this.storageAreaId = v; }
    public int getReceiptSeq() { return receiptSeq; }
    public void setReceiptSeq(int v) { this.receiptSeq = v; }
    public String getReceiptNumber() { return receiptNumber; }
    public void setReceiptNumber(String v) { this.receiptNumber = v; }
    public Source getSource() { return source; }
    public void setSource(Source v) { this.source = v; }
    public String getSupplierName() { return supplierName; }
    public void setSupplierName(String v) { this.supplierName = v; }
    public String getReference() { return reference; }
    public void setReference(String v) { this.reference = v; }
    public String getNote() { return note; }
    public void setNote(String v) { this.note = v; }
    public Status getStatus() { return status; }
    public String getRequestKey() { return requestKey; }
    public void setRequestKey(String v) { this.requestKey = v; }
    public UUID getReceivedById() { return receivedById; }
    public void setReceivedById(UUID v) { this.receivedById = v; }
    public String getReceivedBy() { return receivedBy; }
    public void setReceivedBy(String v) { this.receivedBy = v; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getReversedAt() { return reversedAt; }
    public String getReverseReason() { return reverseReason; }
    public String getReversedBy() { return reversedBy; }
    public List<StockReceiptLine> getLines() { return lines; }
}
