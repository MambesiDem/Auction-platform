package com.mambesi.action.barcode;

import com.mambesi.action.listing.ProductListing;
import com.mambesi.action.listing.ProductListingRepository;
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
class BarcodeTest {

    @Autowired BarcodeService barcodes;
    @Autowired ProductListingRepository listings;
    @Autowired SellerProfileService profiles;
    @Autowired UserRepository users;

    User owner;
    SellerProfile profile;

    @BeforeEach
    void setup() {
        owner = user();
        profile = profiles.ensureProfile(owner, SellerProfile.Type.REGISTERED_BUSINESS);
    }

    User user() {
        User u = new User();
        u.setFullName("Test seller");
        u.setEmail(UUID.randomUUID() + "@example.test");
        u.setPassword("test-hash");
        u.setRole(Role.SELLER);
        return users.save(u);
    }

    ProductListing product(User seller, SellerProfile sellerProfile, String title) {
        ProductListing p = new ProductListing();
        p.setSeller(seller);
        p.setSellerProfile(sellerProfile);
        p.setTitle(title);
        p.setDescription("A product used in a test");
        p.setCategory("Drinks");
        p.setCondition(ProductListing.Condition.NEW);
        p.setUnitPrice(new BigDecimal("15.00"));
        p.setStockQuantity(3);
        return listings.save(p);
    }

    @Test
    void generatedCodeIsAValidEan13() {
        ProductListing p = product(owner, profile, "Cola");
        var list = barcodes.generate(owner, p.getId());
        assertEquals(1, list.size());
        String code = list.get(0).code();
        assertEquals(13, code.length());
        assertTrue(code.startsWith("2"));
        assertEquals(BarcodeService.checkDigit(code.substring(0, 12)), code.charAt(12) - '0');
        assertTrue(list.get(0).internal());
    }

    @Test
    void knownCheckDigit() {
        // 4006381333931 is a real EAN-13.
        assertEquals(1, BarcodeService.checkDigit("400638133393"));
    }

    @Test
    void scanFindsTheProduct() {
        ProductListing p = product(owner, profile, "Cola");
        barcodes.add(owner, p.getId(), " 6001234567890 ");
        var hit = barcodes.lookup(owner, "6001234567890");
        assertEquals(p.getId(), hit.id());
        assertEquals(3, hit.stockQuantity());
    }

    @Test
    void sameCodeCannotBeUsedTwiceInOneStoreButCanInAnother() {
        ProductListing a = product(owner, profile, "Cola");
        ProductListing b = product(owner, profile, "Fanta");
        barcodes.add(owner, a.getId(), "6001234567890");

        User other = user();
        SellerProfile otherProfile = profiles.ensureProfile(other, SellerProfile.Type.INFORMAL_BUSINESS);
        ProductListing c = product(other, otherProfile, "Cola too");
        barcodes.add(other, c.getId(), "6001234567890");
        assertEquals(c.getId(), barcodes.lookup(other, "6001234567890").id());
        assertEquals(a.getId(), barcodes.lookup(owner, "6001234567890").id());

        assertThrows(IllegalArgumentException.class, () -> barcodes.add(owner, b.getId(), "6001234567890"));
    }

    @Test
    void oddCodesAndStrangersAreRefused() {
        ProductListing p = product(owner, profile, "Cola");
        User stranger = user();
        assertThrows(IllegalArgumentException.class, () -> barcodes.add(owner, p.getId(), "12"));
        assertThrows(IllegalArgumentException.class, () -> barcodes.add(owner, p.getId(), "no spaces allowed"));
        assertThrows(IllegalArgumentException.class, () -> barcodes.lookup(stranger, "6001234567890"));
    }
}
