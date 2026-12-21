package com.mambesi.action.cart;

import com.mambesi.action.listing.ProductListing;
import com.mambesi.action.listing.ProductListingRepository;
import com.mambesi.action.order.BuyNowReservationService;
import com.mambesi.action.order.Order;
import com.mambesi.action.order.OrderController;
import com.mambesi.action.order.OrderRepository;
import com.mambesi.action.order.OrderStatus;
import com.mambesi.action.seller.SellerProfile;
import com.mambesi.action.seller.SellerProfileService;
import com.mambesi.action.user.Role;
import com.mambesi.action.user.User;
import com.mambesi.action.user.UserRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class CartCheckoutTest {

    @Autowired CartController cart;
    @Autowired OrderController orderController;
    @Autowired OrderRepository orders;
    @Autowired ProductListingRepository listings;
    @Autowired SellerProfileService profiles;
    @Autowired UserRepository users;
    @Autowired BuyNowReservationService reservations;
    @PersistenceContext EntityManager em;

    User user(Role role) {
        User u = new User();
        u.setFullName("Cart " + role);
        u.setEmail(UUID.randomUUID() + "@example.test");
        u.setPassword("x");
        u.setRole(role);
        return users.save(u);
    }

    Authentication auth(User u) {
        return new UsernamePasswordAuthenticationToken(u, null, List.of());
    }

    ProductListing product(User seller, String title, String price, int stock) {
        SellerProfile profile = profiles.ensureProfile(seller, SellerProfile.Type.INFORMAL_BUSINESS);
        ProductListing p = new ProductListing();
        p.setSeller(seller);
        p.setSellerProfile(profile);
        p.setTitle(title);
        p.setDescription("Nice");
        p.setCategory("General");
        p.setCondition(ProductListing.Condition.NEW);
        p.setUnitPrice(new BigDecimal(price));
        p.setStockQuantity(stock);
        p.setStatus(ProductListing.Status.PUBLISHED);
        return listings.save(p);
    }

    ProductListing another(ProductListing like, String title, String price, int stock) {
        ProductListing p = new ProductListing();
        p.setSeller(like.getSeller());
        p.setSellerProfile(like.getSellerProfile());
        p.setTitle(title);
        p.setDescription("Nice");
        p.setCategory("General");
        p.setCondition(ProductListing.Condition.NEW);
        p.setUnitPrice(new BigDecimal(price));
        p.setStockQuantity(stock);
        p.setStatus(ProductListing.Status.PUBLISHED);
        return listings.save(p);
    }

    CartController.CheckoutRequest request(Object... pairs) {
        java.util.ArrayList<CartController.Line> lines = new java.util.ArrayList<>();
        for (int i = 0; i < pairs.length; i += 2) {
            lines.add(new CartController.Line(((ProductListing) pairs[i]).getId(), (Integer) pairs[i + 1]));
        }
        return new CartController.CheckoutRequest(lines);
    }

    @Test
    void itemsFromOneStoreBecomeOneOrderThatReservesEveryItem() {
        User seller = user(Role.SELLER);
        User buyer = user(Role.BUYER);
        ProductListing shirt = product(seller, "T-shirt", "120.00", 5);
        ProductListing cap = another(shirt, "Cap", "50.00", 3);

        var done = cart.checkout(request(shirt, 2, cap, 1), auth(buyer));

        Order order = orders.findById(done.orderId()).orElseThrow();
        assertEquals(OrderStatus.AWAITING_PAYMENT, order.getStatus());
        assertEquals(2, order.getLines().size());
        assertEquals(0, new BigDecimal("290.00").compareTo(BigDecimal.valueOf(order.getAgreedPrice())));
        assertEquals(3, order.getQuantity());
        assertEquals("T-shirt + 1 more item", order.getListingTitle());
        assertEquals(3, listings.findById(shirt.getId()).orElseThrow().getStockQuantity());
        assertEquals(2, listings.findById(cap.getId()).orElseThrow().getStockQuantity());

        var mine = orderController.purchases(auth(buyer));
        assertEquals(1, mine.size());
        assertEquals(2, mine.get(0).lines().size());
        assertEquals("T-shirt", mine.get(0).lines().get(0).title());
    }

    @Test
    void itemsFromDifferentStoresAreRefused() {
        User buyer = user(Role.BUYER);
        ProductListing a = product(user(Role.SELLER), "A", "10.00", 5);
        ProductListing b = product(user(Role.SELLER), "B", "10.00", 5);

        assertThrows(IllegalArgumentException.class,
                () -> cart.checkout(request(a, 1, b, 1), auth(buyer)));
    }

    @Test
    void notEnoughStockOfOneItemRefusesTheWholeOrder() {
        User seller = user(Role.SELLER);
        User buyer = user(Role.BUYER);
        ProductListing shirt = product(seller, "T-shirt", "120.00", 5);
        ProductListing cap = another(shirt, "Cap", "50.00", 1);

        assertThrows(IllegalStateException.class,
                () -> cart.checkout(request(shirt, 2, cap, 2), auth(buyer)));
    }

    @Test
    void ownersCannotBuyTheirOwnItems() {
        User seller = user(Role.SELLER);
        ProductListing shirt = product(seller, "T-shirt", "120.00", 5);

        assertThrows(IllegalArgumentException.class,
                () -> cart.checkout(request(shirt, 1), auth(seller)));
    }

    @Test
    void anUnpaidCartOrderGivesEveryItemBackWhenItExpires() {
        User seller = user(Role.SELLER);
        User buyer = user(Role.BUYER);
        ProductListing shirt = product(seller, "T-shirt", "120.00", 5);
        ProductListing cap = another(shirt, "Cap", "50.00", 3);

        var done = cart.checkout(request(shirt, 2, cap, 3), auth(buyer));

        Order order = orders.findById(done.orderId()).orElseThrow();
        order.setPaymentDeadline(LocalDateTime.now().minusHours(1));
        orders.saveAndFlush(order);
        em.clear();

        reservations.expireIfUnpaid(done.orderId());
        em.flush();
        em.clear();

        assertEquals(OrderStatus.CANCELLED, orders.findById(done.orderId()).orElseThrow().getStatus());
        assertEquals(5, listings.findById(shirt.getId()).orElseThrow().getStockQuantity());
        assertEquals(3, listings.findById(cap.getId()).orElseThrow().getStockQuantity());
    }

    @Test
    void lookupReportsCurrentPriceAndWhatIsNoLongerAvailable() {
        User seller = user(Role.SELLER);
        ProductListing shirt = product(seller, "T-shirt", "120.00", 5);
        ProductListing gone = another(shirt, "Gone", "10.00", 0);
        UUID missing = UUID.randomUUID();

        var views = cart.lookup(new CartController.LookupRequest(List.of(shirt.getId(), gone.getId(), missing)));

        assertEquals(3, views.size());
        assertTrue(views.get(0).available());
        assertEquals(0, new BigDecimal("120.00").compareTo(views.get(0).unitPrice()));
        assertFalse(views.get(1).available());
        assertFalse(views.get(2).available());
    }
}
