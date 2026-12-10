package com.mambesi.action.seller;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class PublicSellerDirectoryTest {

    @Autowired PublicSellerService service;
    @Autowired SellerProfileRepository profiles;

    private SellerProfile store(String name, SellerProfile.Status status) {
        SellerProfile p = new SellerProfile();
        p.setSellerType(SellerProfile.Type.INDIVIDUAL);
        p.setDisplayName(name);
        p.setSlug("t-" + UUID.randomUUID());
        p.setStatus(status);
        return profiles.saveAndFlush(p);
    }

    @Test
    void searchFindsActiveStoresByPartOfNameAndHidesSuspended() {
        String token = "zq" + UUID.randomUUID().toString().substring(0, 8);
        store(token + " Alpha", SellerProfile.Status.ACTIVE);
        store(token + " Beta", SellerProfile.Status.ACTIVE);
        store(token + " Gamma", SellerProfile.Status.SUSPENDED);

        var result = service.search(token.toUpperCase(), 0, 24);

        assertEquals(2, result.total());
        assertEquals(2, result.items().size());
        assertTrue(result.items().get(0).displayName().endsWith("Alpha"));
        assertTrue(result.items().get(1).displayName().endsWith("Beta"));
        assertFalse(result.hasMore());
    }

    @Test
    void pagingReportsTotalAndWhetherThereIsMore() {
        String token = "zq" + UUID.randomUUID().toString().substring(0, 8);
        store(token + " A", SellerProfile.Status.ACTIVE);
        store(token + " B", SellerProfile.Status.ACTIVE);
        store(token + " C", SellerProfile.Status.ACTIVE);

        var first = service.search(token, 0, 2);
        assertEquals(3, first.total());
        assertEquals(2, first.items().size());
        assertTrue(first.hasMore());

        var second = service.search(token, 1, 2);
        assertEquals(1, second.items().size());
        assertFalse(second.hasMore());
    }

    @Test
    void wildcardCharactersInSearchAreIgnoredNotTreatedAsPatterns() {
        String token = "zq" + UUID.randomUUID().toString().substring(0, 8);
        store(token + " Alpha", SellerProfile.Status.ACTIVE);

        var result = service.search("%" + token + "_", 0, 24);

        assertEquals(1, result.total());
    }
}