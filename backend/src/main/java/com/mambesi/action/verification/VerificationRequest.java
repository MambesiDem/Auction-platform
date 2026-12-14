package com.mambesi.action.verification;

import com.mambesi.action.common.AppTime;
import com.mambesi.action.seller.SellerProfile;
import jakarta.persistence.*;

import java.time.LocalDateTime;
import java.util.UUID;

/** A seller's request to be verified. An administrator checks the documents outside the platform. */
@Entity
@Table(name = "verification_requests")
public class VerificationRequest {

    public enum Kind { IDENTITY, BUSINESS }
    public enum Status { PENDING, APPROVED, REJECTED }

    @Id @GeneratedValue private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "seller_profile_id", nullable = false)
    private SellerProfile sellerProfile;

    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20)
    private Kind kind;

    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20)
    private Status status = Status.PENDING;

    @Column(name = "legal_name", nullable = false, length = 150) private String legalName;
    @Column(name = "registration_number", length = 40) private String registrationNumber;
    @Column(name = "contact_phone", nullable = false, length = 30) private String contactPhone;
    @Column(name = "requested_by", length = 255) private String requestedBy;
    @Column(name = "review_note", length = 500) private String reviewNote;
    @Column(name = "reviewed_by", length = 255) private String reviewedBy;
    @Column(name = "reviewed_at") private LocalDateTime reviewedAt;
    @Column(name = "created_at", nullable = false, updatable = false) private LocalDateTime createdAt;

    @PrePersist protected void onCreate() { createdAt = AppTime.now(); }

    public UUID getId() { return id; }
    public SellerProfile getSellerProfile() { return sellerProfile; }
    public void setSellerProfile(SellerProfile v) { sellerProfile = v; }
    public Kind getKind() { return kind; }
    public void setKind(Kind v) { kind = v; }
    public Status getStatus() { return status; }
    public void setStatus(Status v) { status = v; }
    public String getLegalName() { return legalName; }
    public void setLegalName(String v) { legalName = v; }
    public String getRegistrationNumber() { return registrationNumber; }
    public void setRegistrationNumber(String v) { registrationNumber = v; }
    public String getContactPhone() { return contactPhone; }
    public void setContactPhone(String v) { contactPhone = v; }
    public String getRequestedBy() { return requestedBy; }
    public void setRequestedBy(String v) { requestedBy = v; }
    public String getReviewNote() { return reviewNote; }
    public void setReviewNote(String v) { reviewNote = v; }
    public String getReviewedBy() { return reviewedBy; }
    public void setReviewedBy(String v) { reviewedBy = v; }
    public LocalDateTime getReviewedAt() { return reviewedAt; }
    public void setReviewedAt(LocalDateTime v) { reviewedAt = v; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
