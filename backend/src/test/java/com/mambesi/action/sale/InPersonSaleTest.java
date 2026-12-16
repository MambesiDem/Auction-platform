package com.mambesi.action.sale;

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
class InPersonSaleTest {

    @Autowired InPersonSaleService sales;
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
        // Counter sales are for businesses.
        profile = profiles.ensureProfile(seller, SellerProfile.Type.INFORMAL_BUSINESS);
        profiles.ensureProfile(stranger, SellerProfile.Type.INFORMAL_BUSINESS);
    }

    @Test
    void individualSellersCannotRecordCounterSales() {
        User solo = user(Role.SELLER);
        SellerProfile soloProfile = profiles.ensureProfile(solo, SellerProfile.Type.INDIVIDUAL);

        ProductListing p = new ProductListing();
        p.setSeller(solo);
        p.setSellerProfile(soloProfile);
        p.setTitle("Solo product");
        p.setDescription("A product used in a test");
        p.setCategory("Other");
        p.setCondition(ProductListing.Condition.NEW);
        p.setUnitPrice(new BigDecimal("10.00"));
        p.setStockQuantity(5);
        ProductListing saved = listings.save(p);
        stock.recordInitial(saved, solo.getEmail());

        assertThrows(SecurityException.class,
                () -> sales.record(solo, sale("solo-key", saved, 1, new BigDecimal("10.00"))));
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

    InPersonSaleService.SaleInput sale(String key, ProductListing p, int quantity, BigDecimal price) {
        return new InPersonSaleService.SaleInput(key, null, InPersonSale.Payment.CASH,
                "Thandi", "0820000000",
                List.of(new InPersonSaleService.LineInput(p.getId(), quantity, price)));
    }

    int stockOf(ProductListing p) {
        return listings.findById(p.getId()).orElseThrow().getStockQuantity();
    }

    @Test
    void aSaleTakesStockAndGetsNumberedReceipts() {
        ProductListing p = product(10, "50.00");

        InPersonSale first = sales.record(seller, sale(UUID.randomUUID().toString(), p, 3, null));
        InPersonSale second = sales.record(seller, sale(UUID.randomUUID().toString(), p, 1, null));

        assertEquals(7 - 1, stockOf(p));
        assertEquals("S-000001", first.getReceiptNumber());
        assertEquals("S-000002", second.getReceiptNumber());
        assertEquals(0, new BigDecimal("150.00").compareTo(first.getTotal()));
        assertEquals(InPersonSale.Status.COMPLETED, first.getStatus());
    }

    @Test
    void thePriceCanBeLoweredAtTheCounter() {
        ProductListing p = product(5, "100.00");

        InPersonSale sale = sales.record(seller, sale(UUID.randomUUID().toString(), p, 2, new BigDecimal("80")));

        assertEquals(0, new BigDecimal("160.00").compareTo(sale.getTotal()));
    }

    @Test
    void youCannotSellMoreThanIsInStock() {
        ProductListing p = product(2, "50.00");

        assertThrows(IllegalArgumentException.class,
                () -> sales.record(seller, sale(UUID.randomUUID().toString(), p, 3, null)));
        assertEquals(2, stockOf(p));
    }

    @Test
    void sendingTheSameRequestTwiceRecordsOneSale() {
        ProductListing p = product(10, "50.00");
        String key = UUID.randomUUID().toString();

        InPersonSale one = sales.record(seller, sale(key, p, 2, null));
        InPersonSale again = sales.record(seller, sale(key, p, 2, null));

        assertEquals(one.getId(), again.getId());
        assertEquals(8, stockOf(p));
    }

    @Test
    void voidingPutsTheStockBackOnce() {
        ProductListing p = product(10, "50.00");
        InPersonSale sale = sales.record(seller, sale(UUID.randomUUID().toString(), p, 4, null));
        assertEquals(6, stockOf(p));

        InPersonSale voided = sales.voidSale(seller, sale.getId(), "Customer changed their mind");

        assertEquals(InPersonSale.Status.VOIDED, voided.getStatus());
        assertEquals(10, stockOf(p));
        assertThrows(IllegalArgumentException.class,
                () -> sales.voidSale(seller, sale.getId(), "Again"));
        assertEquals(10, stockOf(p));
    }

    @Test
    void voidingNeedsAReason() {
        ProductListing p = product(10, "50.00");
        InPersonSale sale = sales.record(seller, sale(UUID.randomUUID().toString(), p, 1, null));

        assertThrows(IllegalArgumentException.class, () -> sales.voidSale(seller, sale.getId(), "  "));
    }

    @Test
    void anotherSellerCannotSellOrVoidYourProducts() {
        ProductListing p = product(10, "50.00");
        InPersonSale sale = sales.record(seller, sale(UUID.randomUUID().toString(), p, 1, null));

        assertThrows(SecurityException.class,
                () -> sales.record(stranger, sale(UUID.randomUUID().toString(), p, 1, null)));
        assertThrows(SecurityException.class,
                () -> sales.voidSale(stranger, sale.getId(), "Not mine"));
    }

    @Test
    void theSellerSeesTheirOwnSalesOnly() {
        ProductListing p = product(10, "50.00");
        sales.record(seller, sale(UUID.randomUUID().toString(), p, 1, null));

        assertEquals(1, sales.mine(seller, 0, 20).getTotalElements());
        assertEquals(0, sales.mine(stranger, 0, 20).getTotalElements());
    }
}
