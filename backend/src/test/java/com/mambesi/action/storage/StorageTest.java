package com.mambesi.action.storage;

import com.mambesi.action.listing.ProductListing;
import com.mambesi.action.listing.ProductListingRepository;
import com.mambesi.action.listing.StockMovement;
import com.mambesi.action.listing.StockService;
import com.mambesi.action.location.Addresses;
import com.mambesi.action.location.StoreLocationService;
import com.mambesi.action.receiving.StockReceipt;
import com.mambesi.action.receiving.StockReceiptService;
import com.mambesi.action.seller.SellerMember;
import com.mambesi.action.seller.SellerMemberRepository;
import com.mambesi.action.seller.SellerProfile;
import com.mambesi.action.seller.SellerProfileService;
import com.mambesi.action.user.Role;
import com.mambesi.action.user.User;
import com.mambesi.action.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class StorageTest {

    @Autowired StorageService storage;
    @Autowired StockReceiptService receipts;
    @Autowired StoreLocationService branches;
    @Autowired ProductListingRepository listings;
    @Autowired StockService stock;
    @Autowired SellerProfileService profiles;
    @Autowired SellerMemberRepository members;
    @Autowired UserRepository users;

    User owner;
    SellerProfile profile;
    UUID branchId;

    @BeforeEach
    void setup() {
        owner = user(Role.SELLER);
        profile = profiles.ensureProfile(owner, SellerProfile.Type.REGISTERED_BUSINESS);
        branchId = branches.create(owner, profile.getId(), new StoreLocationService.LocationInput(
                "Main branch", null, null, false,
                new Addresses.Input("1 Main Road", null, "Central", "Gqeberha", "Eastern Cape",
                        "6001", null, null, null))).id();
    }

    User user(Role role) {
        User u = new User();
        u.setFullName("Test " + role);
        u.setEmail(UUID.randomUUID() + "@example.test");
        u.setPassword("test-hash");
        u.setRole(role);
        return users.save(u);
    }

    ProductListing product(int sellable) {
        ProductListing p = new ProductListing();
        p.setSeller(owner);
        p.setSellerProfile(profile);
        p.setTitle("Cola 500ml");
        p.setDescription("A product used in a test");
        p.setCategory("Drinks");
        p.setCondition(ProductListing.Condition.NEW);
        p.setUnitPrice(new BigDecimal("15.00"));
        p.setStockQuantity(sellable);
        ProductListing saved = listings.save(p);
        if (sellable > 0) {
            stock.recordInitial(saved, owner.getEmail());
        }
        return saved;
    }

    UUID area(String name) {
        return storage.createArea(owner, branchId, name).areas().stream()
                .filter(a -> a.name().equals(name)).findFirst().orElseThrow().id();
    }

    void receiveIntoArea(ProductListing p, UUID areaId, int quantity) {
        receipts.record(owner, new StockReceiptService.ReceiptInput(
                UUID.randomUUID().toString(), branchId, StockReceipt.Source.values()[0],
                null, null, null,
                List.of(new StockReceiptService.LineInput(p.getId(), quantity, null)), areaId));
    }

    int sellable(ProductListing p) {
        return listings.findById(p.getId()).orElseThrow().getStockQuantity();
    }

    StorageService.ProductView view(ProductListing p) {
        return storage.overview(owner).products().stream()
                .filter(v -> v.id().equals(p.getId())).findFirst().orElseThrow();
    }

    @Test
    void stockReceivedIntoStorageIsNotSellable() {
        ProductListing p = product(20);
        UUID back = area("Back room");

        receiveIntoArea(p, back, 30);

        assertEquals(20, sellable(p));
        StorageService.ProductView v = view(p);
        assertEquals(20, v.sellable());
        assertEquals(30, v.stored());
        assertEquals(50, v.total());
        assertEquals("Back room", v.areas().get(0).areaName());

        StorageService.Overview o = storage.overview(owner);
        assertEquals(20, o.sellableUnits());
        assertEquals(30, o.storedUnits());
        assertEquals(50, o.totalUnits());
    }

    @Test
    void movingToSellableKeepsTheTotal() {
        ProductListing p = product(20);
        UUID back = area("Back room");
        receiveIntoArea(p, back, 30);

        storage.moveToSellable(owner, p.getId(), back, 10, null);

        assertEquals(30, sellable(p));
        StorageService.ProductView v = view(p);
        assertEquals(20, v.stored());
        assertEquals(50, v.total());
    }

    @Test
    void youCannotMoveMoreThanTheAreaHolds() {
        ProductListing p = product(20);
        UUID back = area("Back room");
        receiveIntoArea(p, back, 30);

        assertThrows(IllegalArgumentException.class,
                () -> storage.moveToSellable(owner, p.getId(), back, 31, null));
    }

    @Test
    void movingToStorageTakesUnitsOffSale() {
        ProductListing p = product(20);
        UUID back = area("Back room");

        storage.moveToStorage(owner, p.getId(), back, 5, null);

        assertEquals(15, sellable(p));
        StorageService.ProductView v = view(p);
        assertEquals(5, v.stored());
        assertEquals(20, v.total());
    }

    @Test
    void youCannotPutAwayMoreThanIsSellable() {
        ProductListing p = product(20);
        UUID back = area("Back room");

        assertThrows(IllegalArgumentException.class,
                () -> storage.moveToStorage(owner, p.getId(), back, 21, null));
    }

    @Test
    void salesOnlyDrawOnTheSellableStock() {
        ProductListing p = product(20);
        UUID back = area("Back room");
        receiveIntoArea(p, back, 30);

        assertThrows(IllegalArgumentException.class, () -> stock.adjust(owner, p.getId(), branchId, -25,
                StockMovement.Reason.SOLD_IN_STORE, null));
    }

    @Test
    void damagedAndCountedUnitsInAnAreaAreRecorded() {
        ProductListing p = product(0);
        UUID back = area("Back room");
        receiveIntoArea(p, back, 30);

        storage.adjust(owner, p.getId(), back, -3, StockMovement.Reason.DAMAGED, "Leaking");
        assertEquals(27, view(p).stored());

        storage.stocktake(owner, p.getId(), back, 25, "Counted the shelf");
        assertEquals(25, view(p).stored());
    }

    @Test
    void anAreaWithStockCannotBeClosed() {
        ProductListing p = product(0);
        UUID back = area("Back room");
        receiveIntoArea(p, back, 5);

        assertThrows(IllegalArgumentException.class, () -> storage.archiveArea(owner, back));
    }

    @Test
    void anEmptyAreaCanBeClosed() {
        UUID back = area("Back room");

        storage.archiveArea(owner, back);

        assertTrue(storage.overview(owner).areas().isEmpty());
    }

    @Test
    void areaNamesAreUniquePerBranch() {
        area("Back room");

        assertThrows(IllegalArgumentException.class, () -> storage.createArea(owner, branchId, "back room"));
    }

    @Test
    void aBranchWithStoredStockCannotBeArchived() {
        ProductListing p = product(0);
        UUID back = area("Back room");
        receiveIntoArea(p, back, 5);

        assertThrows(IllegalArgumentException.class, () -> storage.requireNoStoredStock(branchId));
    }

    @Test
    void aReceiptIntoStorageCanBeReversed() {
        ProductListing p = product(0);
        UUID back = area("Back room");
        StockReceipt receipt = receipts.record(owner, new StockReceiptService.ReceiptInput(
                UUID.randomUUID().toString(), branchId, StockReceipt.Source.values()[0], null, null, null,
                List.of(new StockReceiptService.LineInput(p.getId(), 30, null)), back));
        assertEquals(back, receipt.getStorageAreaId());

        receipts.reverse(owner, receipt.getId(), "Entered by mistake");

        assertTrue(storage.overview(owner).products().isEmpty());
    }

    @Test
    void aReceiptCannotBeReversedOnceItsStockMovedOut() {
        ProductListing p = product(0);
        UUID back = area("Back room");
        StockReceipt receipt = receipts.record(owner, new StockReceiptService.ReceiptInput(
                UUID.randomUUID().toString(), branchId, StockReceipt.Source.values()[0], null, null, null,
                List.of(new StockReceiptService.LineInput(p.getId(), 30, null)), back));
        storage.moveToSellable(owner, p.getId(), back, 10, null);

        assertThrows(IllegalArgumentException.class,
                () -> receipts.reverse(owner, receipt.getId(), "Entered by mistake"));
    }

    @Test
    void salesStaffCannotMoveStock() {
        ProductListing p = product(20);
        UUID back = area("Back room");
        User clerk = user(Role.SELLER);
        members.save(new SellerMember(profile, clerk, SellerMember.Role.SALES));

        assertThrows(SecurityException.class, () -> storage.moveToStorage(clerk, p.getId(), back, 1, null));
    }

    @Test
    void anAreaFromAnotherStoreCannotBeUsed() {
        ProductListing p = product(20);
        User other = user(Role.SELLER);
        SellerProfile otherProfile = profiles.ensureProfile(other, SellerProfile.Type.REGISTERED_BUSINESS);
        UUID otherBranch = branches.create(other, otherProfile.getId(), new StoreLocationService.LocationInput(
                "Other branch", null, null, false,
                new Addresses.Input("2 Other Road", null, "Central", "Gqeberha", "Eastern Cape",
                        "6001", null, null, null))).id();
        UUID foreign = storage.createArea(other, otherBranch, "Foreign room").areas().get(0).id();

        assertThrows(IllegalArgumentException.class,
                () -> storage.moveToStorage(owner, p.getId(), foreign, 1, null));
    }

    @Test
    void productWithNoStockCanBeSavedThenFilledFromStorage() {
        ProductListing p = new ProductListing();
        p.setSeller(owner);
        p.setSellerProfile(profile);
        p.setTitle("Empty shelf item");
        p.setDescription("Saved before any stock arrived");
        p.setCategory("Drinks");
        p.setCondition(ProductListing.Condition.NEW);
        p.setUnitPrice(new BigDecimal("9.00"));
        p.setStockQuantity(0);
        ProductListing saved = listings.save(p);
        stock.recordInitial(saved, owner.getEmail());
        assertEquals(0, sellable(saved));

        UUID back = area("Back room");
        receiveIntoArea(saved, back, 12);
        assertEquals(0, sellable(saved));

        storage.moveToSellable(owner, saved.getId(), back, 5, "Put on sale when published");
        assertEquals(5, sellable(saved));
        assertEquals(7, view(saved).stored());
    }
}
