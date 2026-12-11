package com.mambesi.action.auction;

import com.mambesi.action.auction.dto.AuctionRequest;
import com.mambesi.action.bid.BidService;
import com.mambesi.action.common.AppTime;
import com.mambesi.action.user.Role;
import com.mambesi.action.user.User;
import com.mambesi.action.user.UserRepository;
import org.springframework.test.util.ReflectionTestUtils;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class AuctionEditTest {

    @Autowired AuctionRepository auctions;
    @Autowired AuctionService auctionService;
    @Autowired BidService bidService;
    @Autowired UserRepository users;

    User seller, buyer, other;

    @BeforeEach
    void setup() {
        seller = user(Role.SELLER);
        buyer = user(Role.BUYER);
        other = user(Role.SELLER);
    }

    User user(Role role) {
        User u = new User();
        u.setFullName("Test " + role);
        u.setEmail(UUID.randomUUID() + "@example.test");
        u.setPassword("test-hash");
        u.setRole(role);
        return users.save(u);
    }

    AuctionItem auction(boolean started) {
        AuctionItem x = new AuctionItem();
        x.setOwner(seller);
        x.setTitle("Old title");
        x.setDescription("Old description");
        x.setStartingPrice(100);
        x.setStartTime(started ? AppTime.now().minusMinutes(5) : AppTime.now().plusHours(1));
        x.setEndTime(AppTime.now().plusHours(5));
        x.setCommissionRate(0.08);
        return auctions.save(x);
    }

    // The request has no setters, so its fields are filled in directly.
    AuctionRequest request(Map<String, Object> values) {
        AuctionRequest r = new AuctionRequest();
        values.forEach((name, value) -> ReflectionTestUtils.setField(r, name, value));
        return r;
    }

    Map<String, Object> edit() {
        return new java.util.HashMap<>(Map.<String, Object>of(
                "title", "New title",
                "description", "New description",
                "startingPrice", 150.0,
                "startTime", AppTime.now().plusHours(2),
                "endTime", AppTime.now().plusHours(8),
                "category", "Electronics"));
    }

    @Test
    void sellerCanChangeAnAuctionThatHasNoBids() {
        AuctionItem x = auction(false);

        AuctionItem saved = auctionService.updateAuction(x.getId(), request(edit()), seller.getEmail());

        assertEquals("New title", saved.getTitle());
        assertEquals(150, saved.getStartingPrice());
        assertEquals(150, saved.getCurrentPrice());
        assertEquals("Electronics", saved.getCategory());
    }

    @Test
    void aLiveAuctionKeepsItsStartTime() {
        AuctionItem x = auction(true);
        var start = x.getStartTime();

        AuctionItem saved = auctionService.updateAuction(x.getId(), request(edit()), seller.getEmail());

        assertEquals(start, saved.getStartTime());
        assertEquals("New title", saved.getTitle());
    }

    @Test
    void anAuctionWithABidCannotBeChanged() {
        AuctionItem x = auction(true);
        bidService.placeBid(x.getId(), 100, buyer.getEmail());

        assertThrows(IllegalArgumentException.class,
                () -> auctionService.updateAuction(x.getId(), request(edit()), seller.getEmail()));
        assertEquals("Old title", auctions.findById(x.getId()).orElseThrow().getTitle());
    }

    @Test
    void anotherSellerCannotChangeIt() {
        AuctionItem x = auction(false);

        assertThrows(RuntimeException.class,
                () -> auctionService.updateAuction(x.getId(), request(edit()), other.getEmail()));
    }

    @Test
    void theEndMustBeInTheFuture() {
        AuctionItem x = auction(true);
        Map<String, Object> values = edit();
        values.put("endTime", AppTime.now().minusMinutes(1));

        assertThrows(IllegalArgumentException.class,
                () -> auctionService.updateAuction(x.getId(), request(values), seller.getEmail()));
    }
}
