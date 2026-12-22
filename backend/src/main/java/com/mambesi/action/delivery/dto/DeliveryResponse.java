package com.mambesi.action.delivery.dto;

import com.mambesi.action.delivery.DeliveryStatus;
import com.mambesi.action.location.Addresses;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

public class DeliveryResponse {

    private UUID id;
    private String pickupCode;
    private String deliveryCode;
    public String getPickupCode(){return pickupCode;}
    public void setPickupCode(String s){pickupCode=s;}
    public String getDeliveryCode(){return deliveryCode;}
    public void setDeliveryCode(String s){deliveryCode=s;}
    private UUID auctionId;
    private String auctionTitle;
    private String sellerEmail;
    private String buyerEmail;
    private String driverEmail;
    private DeliveryStatus status;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private UUID orderId;
    private String listingTitle;

    private String pickupArea, dropoffArea;
    private String pickupLocationName, pickupPhone, dropoffRecipientName, dropoffPhone;
    private Addresses.View pickupAddress, dropoffAddress;

    // Delivery money. The buyer only ever gets deliveryPrice.
    // Drivers also get payout (their share), platformShare and distanceKm.
    private BigDecimal deliveryPrice, payout, platformShare, distanceKm;

    public BigDecimal getDeliveryPrice() { return deliveryPrice; }
    public void setDeliveryPrice(BigDecimal v) { this.deliveryPrice = v; }
    public BigDecimal getPayout() { return payout; }
    public void setPayout(BigDecimal v) { this.payout = v; }
    public BigDecimal getPlatformShare() { return platformShare; }
    public void setPlatformShare(BigDecimal v) { this.platformShare = v; }
    public BigDecimal getDistanceKm() { return distanceKm; }
    public void setDistanceKm(BigDecimal v) { this.distanceKm = v; }

    // Rounded to about 1 km, so a driver can sort and map jobs before accepting without learning the exact address.
    private BigDecimal pickupApproxLat, pickupApproxLng, dropoffApproxLat, dropoffApproxLng;

    public BigDecimal getPickupApproxLat() { return pickupApproxLat; }
    public void setPickupApproxLat(BigDecimal v) { this.pickupApproxLat = v; }
    public BigDecimal getPickupApproxLng() { return pickupApproxLng; }
    public void setPickupApproxLng(BigDecimal v) { this.pickupApproxLng = v; }
    public BigDecimal getDropoffApproxLat() { return dropoffApproxLat; }
    public void setDropoffApproxLat(BigDecimal v) { this.dropoffApproxLat = v; }
    public BigDecimal getDropoffApproxLng() { return dropoffApproxLng; }
    public void setDropoffApproxLng(BigDecimal v) { this.dropoffApproxLng = v; }

    public String getPickupArea() { return pickupArea; }
    public void setPickupArea(String v) { this.pickupArea = v; }
    public String getDropoffArea() { return dropoffArea; }
    public void setDropoffArea(String v) { this.dropoffArea = v; }
    public String getPickupLocationName() { return pickupLocationName; }
    public void setPickupLocationName(String v) { this.pickupLocationName = v; }
    public String getPickupPhone() { return pickupPhone; }
    public void setPickupPhone(String v) { this.pickupPhone = v; }
    public String getDropoffRecipientName() { return dropoffRecipientName; }
    public void setDropoffRecipientName(String v) { this.dropoffRecipientName = v; }
    public String getDropoffPhone() { return dropoffPhone; }
    public void setDropoffPhone(String v) { this.dropoffPhone = v; }
    public Addresses.View getPickupAddress() { return pickupAddress; }
    public void setPickupAddress(Addresses.View v) { this.pickupAddress = v; }
    public Addresses.View getDropoffAddress() { return dropoffAddress; }
    public void setDropoffAddress(Addresses.View v) { this.dropoffAddress = v; }

    public DeliveryResponse(UUID id, UUID auctionId, String auctionTitle,
                            String sellerEmail, String buyerEmail, String driverEmail,
                            DeliveryStatus status, LocalDateTime createdAt,
                            LocalDateTime updatedAt) {
        this.id = id;
        this.auctionId = auctionId;
        this.auctionTitle = auctionTitle;
        this.sellerEmail = sellerEmail;
        this.buyerEmail = buyerEmail;
        this.driverEmail = driverEmail;
        this.status = status;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }

    public UUID getId() { return id; }
    public UUID getAuctionId() { return auctionId; }
    public String getAuctionTitle() { return auctionTitle; }
    public String getSellerEmail() { return sellerEmail; }
    public String getBuyerEmail() { return buyerEmail; }
    public void setBuyerEmail(String v) { this.buyerEmail = v; }
    public String getDriverEmail() { return driverEmail; }
    public DeliveryStatus getStatus() { return status; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public UUID getOrderId() {
        return orderId;
    }

    public void setOrderId(UUID orderId) {
        this.orderId = orderId;
    }

    public String getListingTitle() {
        return listingTitle;
    }

    public void setListingTitle(String listingTitle) {
        this.listingTitle = listingTitle;
    }
}