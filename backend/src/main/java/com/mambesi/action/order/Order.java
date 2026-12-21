package com.mambesi.action.order;

import com.mambesi.action.auction.AuctionItem;
import com.mambesi.action.common.AppTime;
import com.mambesi.action.common.Money;
import com.mambesi.action.listing.ProductListing;
import com.mambesi.action.seller.SellerProfile;
import com.mambesi.action.user.User;
import jakarta.persistence.*;
import com.mambesi.action.location.Address;
import com.mambesi.action.location.StoreLocation;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "orders")
public class Order {

    @Id
    @GeneratedValue
    private UUID id;

    @Version
    private Long version;

    @Column(length = 1000)
    private String listingTitle;

    @Column(length = 10000)
    private String listingDescription;

    @ManyToOne(fetch = FetchType.LAZY, optional = true)
    @JoinColumn(name = "auction_id", nullable = true)
    private AuctionItem auctionItem;

    @ManyToOne(fetch = FetchType.LAZY, optional = true)
    @JoinColumn(name = "product_listing_id", nullable = true)
    private ProductListing productListing;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "buyer_id", nullable = false)
    private User buyer;

    // Nullable during migration of existing auction orders.
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "seller_id")
    private User seller;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "seller_profile_id")
    private SellerProfile sellerProfile;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private OrderStatus status;

    // Saved commission policy for this order.
    @Column(nullable = false)
    private double commissionRate;

    // Total item amount: unit price multiplied by quantity.
    // Delivery charges are not included here.
    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal agreedPrice;

    // Nullable until existing orders have been backfilled.
    @Column(precision = 19, scale = 2)
    private BigDecimal unitPrice;

    // One auction item or lot counts as one unit.
    @Column
    private Integer quantity;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column
    private LocalDateTime paymentDeadline;

    @Column
    private LocalDateTime updatedAt;

    @Column
    private String lastActorEmail;

    @Column(length = 6000)
    private String lastReason;

    // The buyer's chosen drop-off, kept as this order's own copy.
    @ManyToOne(fetch = FetchType.LAZY, cascade = CascadeType.ALL)
    @JoinColumn(name = "dropoff_address_id")
    private Address dropoffAddress;

    @Column(length = 120)
    private String dropoffRecipientName;

    @Column(length = 20)
    private String dropoffPhone;

    // The store location the seller will hand over from. Empty means "use the default".
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "pickup_location_id")
    private StoreLocation pickupLocation;

    public Address getDropoffAddress() { return dropoffAddress; }
    public void setDropoffAddress(Address v) { this.dropoffAddress = v; }
    public String getDropoffRecipientName() { return dropoffRecipientName; }
    public void setDropoffRecipientName(String v) { this.dropoffRecipientName = v; }
    public String getDropoffPhone() { return dropoffPhone; }
    public void setDropoffPhone(String v) { this.dropoffPhone = v; }
    public StoreLocation getPickupLocation() { return pickupLocation; }
    public void setPickupLocation(StoreLocation v) { this.pickupLocation = v; }

    // Delivery price, fixed when the buyer starts paying. Later address edits never change it.
    @Column(precision = 19, scale = 2)
    private BigDecimal deliveryFee;

    @Column(precision = 19, scale = 2)
    private BigDecimal deliveryDriverAmount;

    @Column(precision = 19, scale = 2)
    private BigDecimal deliveryPlatformAmount;

    @Column(precision = 6, scale = 1)
    private BigDecimal deliveryDistanceKm;

    @Column(length = 12)
    private String deliveryDistanceSource;

    @Column
    private LocalDateTime deliveryQuotedAt;

    public BigDecimal getDeliveryFee() { return deliveryFee; }
    public BigDecimal getDeliveryDriverAmount() { return deliveryDriverAmount; }
    public BigDecimal getDeliveryPlatformAmount() { return deliveryPlatformAmount; }
    public BigDecimal getDeliveryDistanceKm() { return deliveryDistanceKm; }
    public String getDeliveryDistanceSource() { return deliveryDistanceSource; }
    public LocalDateTime getDeliveryQuotedAt() { return deliveryQuotedAt; }

    public void lockDeliveryQuote(BigDecimal fee, BigDecimal driverAmount, BigDecimal platformAmount,
                                  BigDecimal distanceKm, String source) {
        this.deliveryFee = fee;
        this.deliveryDriverAmount = driverAmount;
        this.deliveryPlatformAmount = platformAmount;
        this.deliveryDistanceKm = distanceKm;
        this.deliveryDistanceSource = source;
        this.deliveryQuotedAt = AppTime.now();
    }

    public void clearDeliveryQuote() {
        this.deliveryFee = null;
        this.deliveryDriverAmount = null;
        this.deliveryPlatformAmount = null;
        this.deliveryDistanceKm = null;
        this.deliveryDistanceSource = null;
        this.deliveryQuotedAt = null;
    }

    // Items of a cart checkout. Empty for auction orders and for single-item Buy Now orders
    // made before carts, which keep using the listing, quantity and price above.
    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("position ASC")
    @org.hibernate.annotations.BatchSize(size = 50)
    private List<OrderLine> lines = new ArrayList<>();

    public List<OrderLine> getLines() { return lines; }

    public void addLine(OrderLine line) {
        line.setOrder(this);
        lines.add(line);
    }

    public Order() {}

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = AppTime.now();
        this.createdAt = now;
        this.updatedAt = now;

        if (this.status == null) {
            this.status = OrderStatus.AWAITING_PAYMENT;
        }

        // Populate the new fields for newly created auction orders.
        // Existing database rows require a separate backfill.
        if (this.auctionItem != null) {
            if (this.seller == null) {
                this.seller = this.auctionItem.getOwner();
            }

            if (this.quantity == null) {
                this.quantity = 1;
            }

            if (this.unitPrice == null) {
                this.unitPrice = this.agreedPrice;
            }
        }
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = AppTime.now();
    }

    public UUID getId() {
        return id;
    }

    public String getListingTitle() {
        return listingTitle;
    }

    public void setListingTitle(String listingTitle) {
        this.listingTitle = listingTitle;
    }

    public String getListingDescription() {
        return listingDescription;
    }

    public void setListingDescription(String listingDescription) {
        this.listingDescription = listingDescription;
    }

    public AuctionItem getAuctionItem() {
        return auctionItem;
    }

    public void setAuctionItem(AuctionItem auctionItem) {
        this.auctionItem = auctionItem;
    }

    public ProductListing getProductListing() {
        return productListing;
    }

    public void setProductListing(ProductListing productListing) {
        this.productListing = productListing;
    }

    public User getBuyer() {
        return buyer;
    }

    public void setBuyer(User buyer) {
        this.buyer = buyer;
    }

    public User getSeller() {
        return seller;
    }

    public void setSeller(User seller) {
        this.seller = seller;
    }

    public OrderStatus getStatus() {
        return status;
    }

    public void setStatus(OrderStatus status) {
        this.status = status;
    }

    public SellerProfile getSellerProfile() { return sellerProfile; }
    public void setSellerProfile(SellerProfile sellerProfile) { this.sellerProfile = sellerProfile; }

    public double getCommissionRate() {
        return commissionRate;
    }

    public void setCommissionRate(double commissionRate) {
        this.commissionRate = commissionRate;
    }

    // Preserve the existing API for auction and payment code.
    public double getAgreedPrice() {
        return agreedPrice == null ? 0.0 : agreedPrice.doubleValue();
    }

    public void setAgreedPrice(double agreedPrice) {
        this.agreedPrice = Money.value(agreedPrice);
    }

    // Exact decimal access for future quantity calculations.
    public BigDecimal getAgreedPriceAmount() {
        return agreedPrice;
    }

    public BigDecimal getUnitPrice() {
        return unitPrice;
    }

    public void setUnitPrice(BigDecimal unitPrice) {
        if (unitPrice == null || unitPrice.signum() <= 0) {
            throw new IllegalArgumentException(
                    "Unit price must be greater than zero."
            );
        }

        try {
            this.unitPrice = unitPrice.setScale(
                    2,
                    RoundingMode.UNNECESSARY
            );
        } catch (ArithmeticException exception) {
            throw new IllegalArgumentException(
                    "Unit price may have at most two decimal places."
            );
        }
    }

    public Integer getQuantity() {
        return quantity;
    }

    public void setQuantity(Integer quantity) {
        if (quantity == null || quantity < 1) {
            throw new IllegalArgumentException(
                    "Quantity must be a whole number greater than zero."
            );
        }

        this.quantity = quantity;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getPaymentDeadline() {
        return paymentDeadline;
    }

    public void setPaymentDeadline(LocalDateTime paymentDeadline) {
        this.paymentDeadline = paymentDeadline;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public String getLastActorEmail() {
        return lastActorEmail;
    }

    public void setLastActorEmail(String lastActorEmail) {
        this.lastActorEmail = lastActorEmail;
    }

    public String getLastReason() {
        return lastReason;
    }

    public void setLastReason(String lastReason) {
        this.lastReason = lastReason;
    }
}