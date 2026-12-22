package com.mambesi.action.driver;

import com.mambesi.action.common.AppTime;
import com.mambesi.action.user.User;
import jakarta.persistence.*;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * A driver's application and working details. One per driver account.
 * A driver may take jobs only while the status is APPROVED.
 */
@Entity
@Table(name = "driver_profiles")
public class DriverProfile {

    public enum Status { PENDING, APPROVED, REJECTED, SUSPENDED }

    public enum VehicleType { BIKE, MOTORBIKE, CAR, BAKKIE, VAN, TRUCK, OTHER }

    @Id
    @GeneratedValue
    private UUID id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status = Status.PENDING;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type", length = 20)
    private VehicleType vehicleType;

    @Column(name = "vehicle_description", length = 80)
    private String vehicleDescription;

    @Column(name = "plate_number", length = 15)
    private String plateNumber;

    @Column(name = "service_area", length = 100)
    private String serviceArea;

    @Column(name = "contact_phone", length = 20)
    private String contactPhone;

    @Column(name = "review_note", length = 500)
    private String reviewNote;

    @Column(name = "reviewed_by", length = 255)
    private String reviewedBy;

    @Column(name = "reviewed_at")
    private LocalDateTime reviewedAt;

    @Column(name = "bank_name", length = 80)
    private String bankName;

    @Column(name = "account_holder", length = 120)
    private String accountHolder;

    @Column(name = "account_type", length = 20)
    private String accountType;

    @Column(name = "account_number", length = 20)
    private String accountNumber;

    @Column(name = "branch_code", length = 10)
    private String branchCode;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        createdAt = AppTime.now();
        updatedAt = createdAt;
    }

    @PreUpdate
    protected void onUpdate() { updatedAt = AppTime.now(); }

    public DriverProfile() {}

    /** An already-approved profile, for drivers who existed before approval was introduced and for tests. */
    public static DriverProfile approved(User user) {
        DriverProfile p = new DriverProfile();
        p.user = user;
        p.status = Status.APPROVED;
        return p;
    }

    public boolean hasPayoutDetails() {
        return accountNumber != null && !accountNumber.isBlank();
    }

    public UUID getId() { return id; }
    public User getUser() { return user; }
    public void setUser(User v) { user = v; }
    public Status getStatus() { return status; }
    public void setStatus(Status v) { status = v; }
    public VehicleType getVehicleType() { return vehicleType; }
    public void setVehicleType(VehicleType v) { vehicleType = v; }
    public String getVehicleDescription() { return vehicleDescription; }
    public void setVehicleDescription(String v) { vehicleDescription = v; }
    public String getPlateNumber() { return plateNumber; }
    public void setPlateNumber(String v) { plateNumber = v; }
    public String getServiceArea() { return serviceArea; }
    public void setServiceArea(String v) { serviceArea = v; }
    public String getContactPhone() { return contactPhone; }
    public void setContactPhone(String v) { contactPhone = v; }
    public String getReviewNote() { return reviewNote; }
    public void setReviewNote(String v) { reviewNote = v; }
    public String getReviewedBy() { return reviewedBy; }
    public void setReviewedBy(String v) { reviewedBy = v; }
    public LocalDateTime getReviewedAt() { return reviewedAt; }
    public void setReviewedAt(LocalDateTime v) { reviewedAt = v; }
    public String getBankName() { return bankName; }
    public void setBankName(String v) { bankName = v; }
    public String getAccountHolder() { return accountHolder; }
    public void setAccountHolder(String v) { accountHolder = v; }
    public String getAccountType() { return accountType; }
    public void setAccountType(String v) { accountType = v; }
    public String getAccountNumber() { return accountNumber; }
    public void setAccountNumber(String v) { accountNumber = v; }
    public String getBranchCode() { return branchCode; }
    public void setBranchCode(String v) { branchCode = v; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
}
