package com.mambesi.action.sale;

import com.mambesi.action.common.AppTime;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** A sale made face to face. The money goes straight to the seller, not through ConnSB. */
@Entity
@Table(name = "in_person_sales")
public class InPersonSale {

    public enum Status { COMPLETED, VOIDED }

    public enum Payment { CASH, CARD, EFT, OTHER }

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "seller_id", nullable = false, updatable = false)
    private UUID sellerId;

    @Column(name = "seller_profile_id", updatable = false)
    private UUID sellerProfileId;

    @Column(name = "branch_id", updatable = false)
    private UUID branchId;

    @Column(name = "receipt_seq", nullable = false, updatable = false)
    private int receiptSeq;

    @Column(name = "receipt_number", nullable = false, length = 30, updatable = false)
    private String receiptNumber;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_method", nullable = false, length = 20, updatable = false)
    private Payment paymentMethod;

    @Column(nullable = false, precision = 19, scale = 2, updatable = false)
    private BigDecimal total;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status = Status.COMPLETED;

    @Column(name = "customer_name", length = 120, updatable = false)
    private String customerName;

    @Column(name = "customer_phone", length = 30, updatable = false)
    private String customerPhone;

    // Sent by the screen, so a repeated tap or a retry records the sale only once.
    @Column(name = "request_key", nullable = false, length = 64, updatable = false)
    private String requestKey;

    @Column(name = "recorded_by_id", nullable = false, updatable = false)
    private UUID recordedById;

    @Column(name = "recorded_by", nullable = false, updatable = false)
    private String recordedBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "voided_at")
    private LocalDateTime voidedAt;

    @Column(name = "void_reason", length = 500)
    private String voidReason;

    @Column(name = "voided_by")
    private String voidedBy;

    @OneToMany(mappedBy = "sale", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("title ASC")
    private List<InPersonSaleLine> lines = new ArrayList<>();

    @PrePersist
    protected void onCreate() {
        createdAt = AppTime.now();
    }

    public void addLine(InPersonSaleLine line) {
        line.setSale(this);
        lines.add(line);
    }

    public void markVoided(String reason, String actor) {
        this.status = Status.VOIDED;
        this.voidedAt = AppTime.now();
        this.voidReason = reason;
        this.voidedBy = actor;
    }

    public UUID getId() { return id; }
    public UUID getSellerId() { return sellerId; }
    public void setSellerId(UUID v) { this.sellerId = v; }
    public UUID getSellerProfileId() { return sellerProfileId; }
    public void setSellerProfileId(UUID v) { this.sellerProfileId = v; }
    public UUID getBranchId() { return branchId; }
    public void setBranchId(UUID v) { this.branchId = v; }
    public int getReceiptSeq() { return receiptSeq; }
    public void setReceiptSeq(int v) { this.receiptSeq = v; }
    public String getReceiptNumber() { return receiptNumber; }
    public void setReceiptNumber(String v) { this.receiptNumber = v; }
    public Payment getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(Payment v) { this.paymentMethod = v; }
    public BigDecimal getTotal() { return total; }
    public void setTotal(BigDecimal v) { this.total = v; }
    public Status getStatus() { return status; }
    public String getCustomerName() { return customerName; }
    public void setCustomerName(String v) { this.customerName = v; }
    public String getCustomerPhone() { return customerPhone; }
    public void setCustomerPhone(String v) { this.customerPhone = v; }
    public String getRequestKey() { return requestKey; }
    public void setRequestKey(String v) { this.requestKey = v; }
    public UUID getRecordedById() { return recordedById; }
    public void setRecordedById(UUID v) { this.recordedById = v; }
    public String getRecordedBy() { return recordedBy; }
    public void setRecordedBy(String v) { this.recordedBy = v; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getVoidedAt() { return voidedAt; }
    public String getVoidReason() { return voidReason; }
    public String getVoidedBy() { return voidedBy; }
    public List<InPersonSaleLine> getLines() { return lines; }
}
