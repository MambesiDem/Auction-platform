package com.mambesi.action.listing;

import com.mambesi.action.seller.SellerProfile;
import com.mambesi.action.seller.SellerProfileService;
import com.mambesi.action.user.Role;
import com.mambesi.action.user.User;
import com.mambesi.action.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class VariantTest {

    @Autowired ProductListingController controller;
    @Autowired ProductListingRepository listings;
    @Autowired SellerProfileService profiles;
    @Autowired UserRepository users;

    User owner() {
        User u = new User();
        u.setFullName("Variant Seller");
        u.setEmail(UUID.randomUUID() + "@example.test");
        u.setPassword("x");
        u.setRole(Role.SELLER);
        return users.save(u);
    }

    Authentication auth(User u) {
        return new UsernamePasswordAuthenticationToken(u, null, List.of());
    }

    ProductListing product(User seller) {
        SellerProfile profile = profiles.ensureProfile(seller, SellerProfile.Type.INFORMAL_BUSINESS);
        ProductListing p = new ProductListing();
        p.setSeller(seller);
        p.setSellerProfile(profile);
        p.setTitle("T-shirt");
        p.setDescription("Cotton");
        p.setCategory("Clothing");
        p.setCondition(ProductListing.Condition.NEW);
        p.setUnitPrice(new BigDecimal("120.00"));
        p.setStockQuantity(5);
        return listings.save(p);
    }

    @Test
    void firstVariantNeedsBothLabelsAndStartsAsEmptyDraft() {
        User seller = owner();
        ProductListing shirt = product(seller);

        assertThrows(IllegalArgumentException.class, () ->
                controller.addVariant(shirt.getId(), new ProductListingController.VariantRequest("Size M", null), auth(seller)));

        var made = controller.addVariant(shirt.getId(),
                new ProductListingController.VariantRequest("Size M", "Size S"), auth(seller));
        assertEquals("Size M", made.variantLabel());
        assertEquals(0, made.stockQuantity());
        assertEquals(ProductListing.Status.DRAFT, made.status());
        assertEquals(new BigDecimal("120.00"), made.unitPrice());

        ProductListing source = listings.findById(shirt.getId()).orElseThrow();
        assertEquals("Size S", source.getVariantLabel());
        assertEquals(source.getVariantGroupId(), made.variantGroupId());
    }

    @Test
    void laterVariantsJoinTheSameGroupAndLabelsAreUnique() {
        User seller = owner();
        ProductListing shirt = product(seller);
        var m = controller.addVariant(shirt.getId(),
                new ProductListingController.VariantRequest("Size M", "Size S"), auth(seller));
        var l = controller.addVariant(shirt.getId(),
                new ProductListingController.VariantRequest("Size L", null), auth(seller));
        assertEquals(m.variantGroupId(), l.variantGroupId());
        assertEquals(3, listings.findByVariantGroupIdOrderByCreatedAtAsc(m.variantGroupId()).size());

        assertThrows(IllegalArgumentException.class, () ->
                controller.addVariant(shirt.getId(),
                        new ProductListingController.VariantRequest("size m", null), auth(seller)));
    }

    @Test
    void buyersSeeOnlyPublishedVariants() {
        User seller = owner();
        ProductListing shirt = product(seller);
        shirt.setStatus(ProductListing.Status.PUBLISHED);
        listings.save(shirt);
        var m = controller.addVariant(shirt.getId(),
                new ProductListingController.VariantRequest("Size M", "Size S"), auth(seller));

        // The new variant is still a draft.
        var options = controller.variants(shirt.getId());
        assertEquals(1, options.size());
        assertEquals("Size S", options.get(0).label());
        assertTrue(options.get(0).current());

        ProductListing medium = listings.findById(m.id()).orElseThrow();
        medium.setStockQuantity(2);
        medium.setStatus(ProductListing.Status.PUBLISHED);
        listings.save(medium);
        assertEquals(2, controller.variants(shirt.getId()).size());
    }

    @Test
    void someoneElseCannotAddVariants() {
        User seller = owner();
        ProductListing shirt = product(seller);
        User stranger = owner();
        assertThrows(RuntimeException.class, () ->
                controller.addVariant(shirt.getId(),
                        new ProductListingController.VariantRequest("Size M", "Size S"), auth(stranger)));
    }

    @Test
    void browsingShowsOneCardPerVariantGroup() {
        User seller = owner();
        ProductListing shirt = product(seller);
        shirt.setStatus(ProductListing.Status.PUBLISHED);
        listings.save(shirt);
        var m = controller.addVariant(shirt.getId(),
                new ProductListingController.VariantRequest("Size M", "Size S"), auth(seller));
        ProductListing medium = listings.findById(m.id()).orElseThrow();
        medium.setStockQuantity(3);
        medium.setStatus(ProductListing.Status.PUBLISHED);
        listings.save(medium);

        String slug = shirt.getSellerProfile().getSlug();
        var page = controller.browse(0, 20, slug);
        assertEquals(1, page.getTotalElements());
        assertEquals(1, page.getContent().size());
    }

    @Test
    void sellersCanSearchTheirOwnProducts() {
        User seller = owner();
        ProductListing shirt = product(seller);
        User other = owner();
        ProductListing otherShirt = product(other);
        otherShirt.setTitle("T-shirt of someone else");
        listings.save(otherShirt);

        var byTitle = controller.mine(auth(seller), 0, 20, null, false, "t-SHIRT");
        assertEquals(1, byTitle.getTotalElements());
        assertEquals(shirt.getId(), byTitle.getContent().get(0).id());

        assertEquals(1, controller.mine(auth(seller), 0, 20, null, false, "cotton").getTotalElements());
        assertEquals(0, controller.mine(auth(seller), 0, 20, null, false, "nothing like this").getTotalElements());
        assertEquals(0, controller.mine(auth(seller), 0, 20, ProductListing.Status.PUBLISHED, false, "shirt").getTotalElements());
    }

    @Test
    void anItemCanHaveSeveralPicturesAndTheFirstIsTheCover() {
        User seller = owner();
        ProductListing shirt = product(seller);
        var edit = new ProductListingController.EditRequest("T-shirt", "Cotton", "Clothing",
                ProductListing.Condition.NEW, new BigDecimal("120.00"), null,
                List.of("https://img.test/a.jpg", " ", "https://img.test/b.jpg", "https://img.test/a.jpg"));
        var saved = controller.edit(shirt.getId(), edit, auth(seller));

        assertEquals(List.of("https://img.test/a.jpg", "https://img.test/b.jpg"), saved.imageUrls());
        assertEquals("https://img.test/a.jpg", saved.imageUrl());

        // Leaving the list out keeps the pictures.
        var same = controller.edit(shirt.getId(), new ProductListingController.EditRequest("T-shirt", "Cotton",
                "Clothing", ProductListing.Condition.NEW, new BigDecimal("120.00"), null, null), auth(seller));
        assertEquals(2, same.imageUrls().size());

        // An empty list removes them all.
        var none = controller.edit(shirt.getId(), new ProductListingController.EditRequest("T-shirt", "Cotton",
                "Clothing", ProductListing.Condition.NEW, new BigDecimal("120.00"), null, List.of()), auth(seller));
        assertTrue(none.imageUrls().isEmpty());
        assertNull(none.imageUrl());
    }
}
