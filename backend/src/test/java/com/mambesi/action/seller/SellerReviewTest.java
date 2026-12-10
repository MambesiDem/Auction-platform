package com.mambesi.action.seller;

import com.mambesi.action.order.Order;
import com.mambesi.action.order.OrderStatus;
import com.mambesi.action.user.Role;
import com.mambesi.action.user.User;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class SellerReviewTest {

    @Autowired SellerReviewService reviews;
    @Autowired PublicSellerService publicSellers;
    @PersistenceContext EntityManager em;

    private User user(Role role) {
        User u = new User();
        u.setFullName("Thandi Mokoena");
        u.setEmail(UUID.randomUUID() + "@example.test");
        u.setPassword("x");
        u.setRole(role);
        em.persist(u);
        return u;
    }

    private SellerProfile store() {
        SellerProfile p = new SellerProfile();
        p.setSellerType(SellerProfile.Type.INDIVIDUAL);
        p.setDisplayName("Review Test " + UUID.randomUUID());
        p.setSlug("r-" + UUID.randomUUID());
        em.persist(p);
        return p;
    }

    private Order order(User buyer, User seller, SellerProfile profile, OrderStatus status) {
        Order o = new Order();
        o.setBuyer(buyer);
        o.setSeller(seller);
        o.setSellerProfile(profile);
        o.setStatus(status);
        o.setAgreedPrice(100.0);
        o.setCommissionRate(0.1);
        o.setListingTitle("Test item");
        em.persist(o);
        return o;
    }

    @Test
    void deliveredOrderReviewShowsInRatingAndList() {
        User buyer = user(Role.BUYER);
        User seller = user(Role.SELLER);
        SellerProfile profile = store();

        reviews.create(order(buyer, seller, profile, OrderStatus.DELIVERED).getId(), buyer, 5, "Great seller");
        reviews.create(order(buyer, seller, profile, OrderStatus.DELIVERED).getId(), buyer, 4, "  ");

        var card = publicSellers.bySlug(profile.getSlug());
        assertEquals(2, card.reviewCount());
        assertEquals(4.5, card.averageRating());

        var page = reviews.list(profile.getSlug(), 0, 10);
        assertEquals(2, page.total());
        assertEquals("Thandi M.", page.items().get(0).buyerName());
        assertFalse(page.hasMore());
    }

    @Test
    void storeWithNoReviewsHasNoAverage() {
        SellerProfile profile = store();

        var card = publicSellers.bySlug(profile.getSlug());

        assertEquals(0, card.reviewCount());
        assertNull(card.averageRating());
    }

    @Test
    void secondReviewOnSameOrderIsRejected() {
        User buyer = user(Role.BUYER);
        Order order = order(buyer, user(Role.SELLER), store(), OrderStatus.DELIVERED);

        reviews.create(order.getId(), buyer, 5, null);

        assertThrows(IllegalArgumentException.class,
                () -> reviews.create(order.getId(), buyer, 3, "Changed my mind"));
    }

    @Test
    void onlyTheOrdersBuyerCanReview() {
        Order order = order(user(Role.BUYER), user(Role.SELLER), store(), OrderStatus.DELIVERED);
        User stranger = user(Role.BUYER);

        assertThrows(SecurityException.class,
                () -> reviews.create(order.getId(), stranger, 5, null));
    }

    @Test
    void orderMustBeDeliveredFirst() {
        User buyer = user(Role.BUYER);
        Order order = order(buyer, user(Role.SELLER), store(), OrderStatus.AWAITING_PAYMENT);

        assertThrows(IllegalArgumentException.class,
                () -> reviews.create(order.getId(), buyer, 5, null));
    }

    @Test
    void completedOrderCanStillBeReviewed() {
        User buyer = user(Role.BUYER);
        Order order = order(buyer, user(Role.SELLER), store(), OrderStatus.COMPLETED);

        reviews.create(order.getId(), buyer, 5, "Arrived well");
    }

    @Test
    void sellerCannotReviewOwnStore() {
        User both = user(Role.SELLER);
        Order order = order(both, both, store(), OrderStatus.DELIVERED);

        assertThrows(IllegalArgumentException.class,
                () -> reviews.create(order.getId(), both, 5, null));
    }

    @Test
    void ratingMustBeOneToFive() {
        User buyer = user(Role.BUYER);
        Order order = order(buyer, user(Role.SELLER), store(), OrderStatus.DELIVERED);

        assertThrows(IllegalArgumentException.class, () -> reviews.create(order.getId(), buyer, 0, null));
        assertThrows(IllegalArgumentException.class, () -> reviews.create(order.getId(), buyer, 6, null));
    }

    @Test
    void reviewedOrderIdsListsOnlyThisBuyersReviews() {
        User buyer = user(Role.BUYER);
        User other = user(Role.BUYER);
        SellerProfile profile = store();
        Order mine = order(buyer, user(Role.SELLER), profile, OrderStatus.DELIVERED);
        Order theirs = order(other, user(Role.SELLER), profile, OrderStatus.DELIVERED);

        reviews.create(mine.getId(), buyer, 5, null);
        reviews.create(theirs.getId(), other, 3, null);

        assertEquals(List.of(mine.getId()), reviews.reviewedOrderIds(buyer));
    }
}