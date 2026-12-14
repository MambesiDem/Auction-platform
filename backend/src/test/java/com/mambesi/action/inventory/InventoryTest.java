package com.mambesi.action.inventory;

import com.mambesi.action.auction.AuctionItem;
import com.mambesi.action.auction.AuctionService;
import com.mambesi.action.common.AppTime;
import com.mambesi.action.listing.ProductListing;
import com.mambesi.action.listing.ProductListingRepository;
import com.mambesi.action.listing.StockService;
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
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class InventoryTest {

    @Autowired InventoryService inventory;
    @Autowired AuctionService auctions;
    @Autowired ProductListingRepository listings;
    @Autowired StockService stock;
    @Autowired SellerProfileService profiles;
    @Autowired UserRepository users;

    User seller, other;
    SellerProfile profile;

    User user() {
        User u = new User();
        u.setFullName("Test");
        u.setEmail(UUID.randomUUID() + "@example.test");
        u.setPassword("test-hash");
        u.setRole(Role.SELLER);
        return users.save(u);
    }

    @BeforeEach
    void setup() {
        seller = user();
        other = user();
        profile = profiles.ensureProfile(seller, SellerProfile.Type.INDIVIDUAL);
        profiles.ensureProfile(other, SellerProfile.Type.INDIVIDUAL);
    }

    ProductListing product(User owner, SellerProfile p, String title, int qty, ProductListing.Status status) {
        ProductListing l = new ProductListing();
        l.setSeller(owner);
        l.setSellerProfile(p);
        l.setTitle(title);
        l.setDescription("A product used in a test");
        l.setCategory("Other");
        l.setCondition(ProductListing.Condition.NEW);
        l.setUnitPrice(new BigDecimal("10.00"));
        l.setStockQuantity(qty);
        l.setStatus(status);
        ProductListing saved = listings.save(l);
        stock.recordInitial(saved, owner.getEmail());
        return saved;
    }

    @Test
    void emptyStoreHasAllZeros() {
        InventoryService.Overview o = inventory.overview(seller);
        assertEquals(0, o.productsTracked());
        assertEquals(0, o.unitsAvailable());
        assertTrue(o.attention().isEmpty());
    }

    @Test
    void countsUnitsValueAndWhatNeedsAttention() {
        product(seller, profile, "Plenty", 20, ProductListing.Status.PUBLISHED);
        product(seller, profile, "Few", 2, ProductListing.Status.PUBLISHED);
        product(seller, profile, "None", 0, ProductListing.Status.PUBLISHED);
        product(seller, profile, "Draft", 4, ProductListing.Status.DRAFT);

        InventoryService.Overview o = inventory.overview(seller);

        assertEquals(4, o.productsTracked());
        assertEquals(3, o.published());
        assertEquals(1, o.drafts());
        assertEquals(26, o.unitsAvailable());
        assertEquals(0, new BigDecimal("260.00").compareTo(o.retailValue()));
        assertEquals(1, o.lowStock());
        assertEquals(1, o.outOfStock());
        assertEquals(2, o.attention().size());
        assertEquals("None", o.attention().get(0).title());
        assertEquals(1, o.draftsWithStock().size());
    }

    @Test
    void anAuctionUnitShowsAsHeldForTheAuction() {
        ProductListing p = product(seller, profile, "Chair", 3, ProductListing.Status.PUBLISHED);
        AuctionItem a = new AuctionItem();
        a.setTitle("Chair auction");
        a.setDescription("An auction used in a test");
        a.setStartingPrice(100);
        a.setStartTime(AppTime.now().plusHours(1));
        a.setEndTime(AppTime.now().plusHours(5));
        auctions.createAuction(a, seller.getEmail(), p.getId(), null);

        InventoryService.Overview o = inventory.overview(seller);

        assertEquals(1, o.unitsInAuctions());
        assertEquals(2, o.unitsAvailable());
        assertEquals(1, o.auctions().size());
    }

    @Test
    void damagedStockIsListed() {
        ProductListing p = product(seller, profile, "Vase", 5, ProductListing.Status.PUBLISHED);
        stock.adjust(seller, p.getId(), null, -2, com.mambesi.action.listing.StockMovement.Reason.DAMAGED, "Dropped in the shop");

        InventoryService.Overview o = inventory.overview(seller);

        assertEquals(2, o.damagedUnits30d());
        assertEquals("Vase", o.losses().get(0).title());
        assertEquals(3, o.unitsAvailable());
    }

    @Test
    void anotherSellersStockIsNeverIncluded() {
        SellerProfile theirs = profiles.ensureProfile(other, SellerProfile.Type.INDIVIDUAL);
        product(other, theirs, "Not mine", 9, ProductListing.Status.PUBLISHED);

        assertEquals(0, inventory.overview(seller).unitsAvailable());
    }
}
