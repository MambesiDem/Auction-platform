package com.mambesi.action.auction;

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
class AuctionStockTest {

    @Autowired AuctionService auctionService;
    @Autowired ProductListingRepository listings;
    @Autowired StockService stock;
    @Autowired SellerProfileService profiles;
    @Autowired UserRepository users;

    User seller, stranger;
    SellerProfile profile;

    @BeforeEach
    void setup() {
        seller = user(Role.SELLER);
        stranger = user(Role.SELLER);
        profile = profiles.ensureProfile(seller, SellerProfile.Type.INDIVIDUAL);
        profiles.ensureProfile(stranger, SellerProfile.Type.INDIVIDUAL);
    }

    User user(Role role) {
        User u = new User();
        u.setFullName("Test " + role);
        u.setEmail(UUID.randomUUID() + "@example.test");
        u.setPassword("test-hash");
        u.setRole(role);
        return users.save(u);
    }

    ProductListing product(int stockQuantity) {
        ProductListing p = new ProductListing();
        p.setSeller(seller);
        p.setSellerProfile(profile);
        p.setTitle("Test product");
        p.setDescription("A product used in a test");
        p.setCategory("Other");
        p.setCondition(ProductListing.Condition.NEW);
        p.setUnitPrice(new BigDecimal("50.00"));
        p.setStockQuantity(stockQuantity);
        ProductListing saved = listings.save(p);
        stock.recordInitial(saved, seller.getEmail());
        return saved;
    }

    AuctionItem draft() {
        AuctionItem a = new AuctionItem();
        a.setTitle("Test auction");
        a.setDescription("An auction used in a test");
        a.setStartingPrice(100);
        a.setStartTime(AppTime.now().plusHours(1));
        a.setEndTime(AppTime.now().plusHours(5));
        return a;
    }

    int stockOf(ProductListing p) {
        return listings.findById(p.getId()).orElseThrow().getStockQuantity();
    }

    @Test
    void anAuctionSetsAsideOneUnitOfStock() {
        ProductListing p = product(3);

        AuctionItem a = auctionService.createAuction(draft(), seller.getEmail(), p.getId(), null);

        assertEquals(2, stockOf(p));
        assertTrue(a.isStockCommitted());
        assertEquals(p.getId(), a.getProductListingId());
    }

    @Test
    void deletingAnAuctionGivesTheUnitBack() {
        ProductListing p = product(3);
        AuctionItem a = auctionService.createAuction(draft(), seller.getEmail(), p.getId(), null);

        auctionService.deleteAuction(a.getId(), seller.getEmail());

        assertEquals(3, stockOf(p));
    }

    @Test
    void anAuctionThatEndsWithoutASaleGivesTheUnitBackOnce() {
        ProductListing p = product(3);
        AuctionItem a = auctionService.createAuction(draft(), seller.getEmail(), p.getId(), null);
        assertEquals(2, stockOf(p));

        AuctionItem closed = auctionService.closeAuction(a.getId());
        auctionService.closeAuction(a.getId());

        assertFalse(closed.isStockCommitted());
        assertEquals(3, stockOf(p));
    }

    @Test
    void youCannotAuctionAProductWithNoneLeft() {
        ProductListing p = product(1);
        auctionService.createAuction(draft(), seller.getEmail(), p.getId(), null);
        assertEquals(0, stockOf(p));

        assertThrows(IllegalArgumentException.class,
                () -> auctionService.createAuction(draft(), seller.getEmail(), p.getId(), null));
        assertEquals(0, stockOf(p));
    }

    @Test
    void youCannotAuctionSomeoneElsesProduct() {
        ProductListing p = product(3);

        assertThrows(IllegalArgumentException.class,
                () -> auctionService.createAuction(draft(), stranger.getEmail(), p.getId(), null));
        assertEquals(3, stockOf(p));
    }

    @Test
    void aOneOffItemNeedsNoProduct() {
        AuctionItem a = auctionService.createAuction(draft(), seller.getEmail());

        assertFalse(a.isStockCommitted());
        assertNull(a.getProductListingId());
    }
}
