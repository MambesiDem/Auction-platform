package com.mambesi.action.payout;

import com.mambesi.action.common.AppTime;
import com.mambesi.action.seller.SellerProfile;
import jakarta.persistence.*;

import java.time.LocalDateTime;
import java.util.UUID;

/** Where a seller's earnings are paid. One record per seller profile. */
@Entity
@Table(name = "seller_payout_details")
public class SellerPayoutDetails {

    public enum AccountType { CHEQUE, SAVINGS, BUSINESS }

    @Id
    @GeneratedValue
    private UUID id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "seller_profile_id", nullable = false, unique = true)
    private SellerProfile sellerProfile;

    @Column(name = "bank_name", nullable = false, length = 80)
    private String bankName;

    @Column(name = "account_holder", nullable = false, length = 120)
    private String accountHolder;

    @Enumerated(EnumType.STRING)
    @Column(name = "account_type", nullable = false, length = 20)
    private AccountType accountType;

    @Column(name = "account_number", nullable = false, length = 20)
    private String accountNumber;

    @Column(name = "branch_code", nullable = false, length = 10)
    private String branchCode;

    @Column(name = "updated_by", length = 255)
    private String updatedBy;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @PrePersist
    @PreUpdate
    protected void touch() { updatedAt = AppTime.now(); }

    public SellerPayoutDetails() {}

    public UUID getId() { return id; }
    public SellerProfile getSellerProfile() { return sellerProfile; }
    public void setSellerProfile(SellerProfile v) { sellerProfile = v; }
    public String getBankName() { return bankName; }
    public void setBankName(String v) { bankName = v; }
    public String getAccountHolder() { return accountHolder; }
    public void setAccountHolder(String v) { accountHolder = v; }
    public AccountType getAccountType() { return accountType; }
    public void setAccountType(AccountType v) { accountType = v; }
    public String getAccountNumber() { return accountNumber; }
    public void setAccountNumber(String v) { accountNumber = v; }
    public String getBranchCode() { return branchCode; }
    public void setBranchCode(String v) { branchCode = v; }
    public String getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(String v) { updatedBy = v; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
}
