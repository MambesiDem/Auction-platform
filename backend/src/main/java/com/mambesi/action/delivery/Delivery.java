package com.mambesi.action.delivery;

import com.mambesi.action.auction.AuctionItem;
import com.mambesi.action.seller.SellerProfile;
import com.mambesi.action.user.User;
import jakarta.persistence.*;
import com.mambesi.action.order.Order;
import com.mambesi.action.location.Address;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "deliveries")
public class Delivery {

    @Id
    @GeneratedValue
    private UUID id;
    @Version private Long version;
    @Column private String pickupCode;
    @Column private String deliveryCode;
    @Column private Integer pickupCodeAttempts = 0;
    @Column private Integer deliveryCodeAttempts = 0;
    @Column private Boolean deliveryConfirmed = false;
    @Column(length=2000) private String preparationEvidence;
    @Column(length=2000) private String pickupEvidence;
    @Column(length=2000) private String deliveryEvidence;
    public String getPickupCode(){return pickupCode;}
    public void setPickupCode(String value){pickupCode=value;}
    public String getDeliveryCode(){return deliveryCode;}
    public void setDeliveryCode(String value){deliveryCode=value;}
    public int getPickupCodeAttempts(){return pickupCodeAttempts==null?0:pickupCodeAttempts;}
    public void setPickupCodeAttempts(int n){pickupCodeAttempts=n;}
    public int getDeliveryCodeAttempts(){return deliveryCodeAttempts==null?0:deliveryCodeAttempts;}
    public void setDeliveryCodeAttempts(int n){deliveryCodeAttempts=n;}
    public boolean isDeliveryConfirmed(){return Boolean.TRUE.equals(deliveryConfirmed);}
    public void setDeliveryConfirmed(boolean b){deliveryConfirmed=b;}
    public String getPreparationEvidence(){return preparationEvidence;}
    public void setPreparationEvidence(String s){preparationEvidence=s;}
    public String getPickupEvidence(){return pickupEvidence;}
    public void setPickupEvidence(String s){pickupEvidence=s;}
    public String getDeliveryEvidence(){return deliveryEvidence;}
    public void setDeliveryEvidence(String s){deliveryEvidence=s;}

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "auction_id", nullable = true, unique = true)
    private AuctionItem auctionItem;

    // Each delivery belongs to one specific order.
    // Nullable temporarily so existing delivery records remain compatible.
    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "order_id", unique = true)
    private Order order;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "driver_id")
    private User driver;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "buyer_id", nullable = false)
    private User buyer;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "seller_id", nullable = false)
    private User seller;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "seller_profile_id")
    private SellerProfile sellerProfile;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private DeliveryStatus status;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    private LocalDateTime updatedAt;

    // Copies taken when collection was booked. Later edits never change them.
    @ManyToOne(fetch = FetchType.EAGER, cascade = CascadeType.ALL)
    @JoinColumn(name = "pickup_address_id")
    private Address pickupAddress;

    @ManyToOne(fetch = FetchType.EAGER, cascade = CascadeType.ALL)
    @JoinColumn(name = "dropoff_address_id")
    private Address dropoffAddress;

    @Column(length = 120) private String pickupLocationName;
    @Column(length = 20)  private String pickupPhone;
    @Column(length = 120) private String dropoffRecipientName;
    @Column(length = 20)  private String dropoffPhone;

    public Address getPickupAddress() { return pickupAddress; }
    public void setPickupAddress(Address v) { this.pickupAddress = v; }
    public Address getDropoffAddress() { return dropoffAddress; }
    public void setDropoffAddress(Address v) { this.dropoffAddress = v; }
    public String getPickupLocationName() { return pickupLocationName; }
    public void setPickupLocationName(String v) { this.pickupLocationName = v; }
    public String getPickupPhone() { return pickupPhone; }
    public void setPickupPhone(String v) { this.pickupPhone = v; }
    public String getDropoffRecipientName() { return dropoffRecipientName; }
    public void setDropoffRecipientName(String v) { this.dropoffRecipientName = v; }
    public String getDropoffPhone() { return dropoffPhone; }
    public void setDropoffPhone(String v) { this.dropoffPhone = v; }

    @PrePersist
    protected void onCreate() {
        this.createdAt = com.mambesi.action.common.AppTime.now();
        if (this.status == null) this.status = DeliveryStatus.PENDING;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = com.mambesi.action.common.AppTime.now();
    }

    public Delivery() {}

    public UUID getId() { return id; }

    public AuctionItem getAuctionItem() { return auctionItem; }
    public void setAuctionItem(AuctionItem auctionItem) { this.auctionItem = auctionItem; }

    public User getDriver() { return driver; }
    public void setDriver(User driver) { this.driver = driver; }

    public SellerProfile getSellerProfile() { return sellerProfile; }
    public void setSellerProfile(SellerProfile sellerProfile) { this.sellerProfile = sellerProfile; }

    public User getBuyer() { return buyer; }
    public void setBuyer(User buyer) { this.buyer = buyer; }

    public User getSeller() { return seller; }
    public void setSeller(User seller) { this.seller = seller; }

    public DeliveryStatus getStatus() { return status; }
    public void setStatus(DeliveryStatus status) { this.status = status; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public Order getOrder() {
        return order;
    }

    public void setOrder(Order order) {
        this.order = order;
    }
}