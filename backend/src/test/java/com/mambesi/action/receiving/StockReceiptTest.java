package com.mambesi.action.receiving;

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
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class StockReceiptTest {

    @Autowired StockReceiptService receipts;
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

    ProductListing product(int stockQuantity, String price) {
        ProductListing p = new ProductListing();
        p.setSeller(seller);
        p.setSellerProfile(profile);
        p.setTitle("Test product");
        p.setDescription("A product used in a test");
        p.setCategory("Other");
        p.setCondition(ProductListing.Condition.NEW);
        p.setUnitPrice(new BigDecimal(price));
        p.setStockQuantity(stockQuantity);
        ProductListing saved = listings.save(p);
        stock.recordInitial(saved, seller.getEmail());
        return saved;
    }

    StockReceiptService.ReceiptInput receipt(String key, ProductListing p, int quantity) {
        return new StockReceiptService.ReceiptInput(key, null, StockReceipt.Source.SUPPLIER,
                "Cape Wholesale", "INV-1001", null,
                List.of(new StockReceiptService.LineInput(p.getId(), quantity, new BigDecimal("12.50"))));
    }

    int stockOf(ProductListing p) {
        return listings.findById(p.getId()).orElseThrow().getStockQuantity();
    }

    @Test
    void receivingAddsStockAndNumbersTheReceipt() {
        ProductListing p = product(5, "50.00");

        StockReceipt first = receipts.record(seller, receipt(UUID.randomUUID().toString(), p, 20));
        StockReceipt second = receipts.record(seller, receipt(UUID.randomUUID().toString(), p, 5));

        assertEquals(30, stockOf(p));
        assertEquals("R-000001", first.getReceiptNumber());
        assertEquals("R-000002", second.getReceiptNumber());
        assertEquals("Cape Wholesale", first.getSupplierName());
        assertEquals(0, new BigDecimal("12.50").compareTo(first.getLines().get(0).getUnitCost()));
    }

    @Test
    void sendingTheSameRequestTwiceRecordsOneReceipt() {
        ProductListing p = product(5, "50.00");
        String key = UUID.randomUUID().toString();

        StockReceipt one = receipts.record(seller, receipt(key, p, 10));
        StockReceipt again = receipts.record(seller, receipt(key, p, 10));

        assertEquals(one.getId(), again.getId());
        assertEquals(15, stockOf(p));
    }

    @Test
    void reversingTakesTheUnitsBackOutOnce() {
        ProductListing p = product(5, "50.00");
        StockReceipt receipt = receipts.record(seller, receipt(UUID.randomUUID().toString(), p, 10));
        assertEquals(15, stockOf(p));

        StockReceipt reversed = receipts.reverse(seller, receipt.getId(), "Entered twice");

        assertEquals(StockReceipt.Status.REVERSED, reversed.getStatus());
        assertEquals(5, stockOf(p));
        assertThrows(IllegalArgumentException.class,
                () -> receipts.reverse(seller, receipt.getId(), "Again"));
        assertEquals(5, stockOf(p));
    }

    @Test
    void aReceiptCannotBeReversedOnceItsStockIsGone() {
        ProductListing p = product(1, "50.00");
        StockReceipt receipt = receipts.record(seller, receipt(UUID.randomUUID().toString(), p, 3));
        // Sell two of the three. Taking all three back out is no longer possible.
        stock.recordInPersonSale(listings.findByIdForUpdate(p.getId()).orElseThrow(), null, 2,
                seller.getEmail(), UUID.randomUUID(), "test sale");

        assertThrows(IllegalArgumentException.class,
                () -> receipts.reverse(seller, receipt.getId(), "Mistake"));
    }

    @Test
    void anotherSellerCannotReceiveOrReverse() {
        ProductListing p = product(5, "50.00");
        StockReceipt receipt = receipts.record(seller, receipt(UUID.randomUUID().toString(), p, 5));

        assertThrows(SecurityException.class,
                () -> receipts.record(stranger, receipt(UUID.randomUUID().toString(), p, 5)));
        assertThrows(SecurityException.class,
                () -> receipts.reverse(stranger, receipt.getId(), "Not mine"));
    }

    @Test
    void theSellerSeesTheirOwnReceiptsOnly() {
        ProductListing p = product(5, "50.00");
        receipts.record(seller, receipt(UUID.randomUUID().toString(), p, 5));

        assertEquals(1, receipts.mine(seller, 0, 20).getTotalElements());
        assertEquals(0, receipts.mine(stranger, 0, 20).getTotalElements());
    }
}

