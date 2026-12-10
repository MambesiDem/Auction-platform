package com.mambesi.action.location;

import com.mambesi.action.listing.StockService;
import com.mambesi.action.user.User;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.Authentication;

import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class StoreLocationControllerTest {

    @Test
    void stockSummaryReturnsTheBranchTotalsForTheSignedInUser() {
        StoreLocationService locations = mock(StoreLocationService.class);
        StockService stock = mock(StockService.class);
        Authentication auth = mock(Authentication.class);
        User user = new User();
        UUID profile = UUID.randomUUID();
        UUID branch = UUID.randomUUID();
        Map<UUID, StockService.BranchSummary> expected =
                Map.of(branch, new StockService.BranchSummary(3, 12));

        when(auth.getPrincipal()).thenReturn(user);
        when(stock.summaryByBranch(user, profile)).thenReturn(expected);

        StoreLocationController controller = new StoreLocationController(locations, stock);

        assertEquals(expected, controller.stockSummary(profile, auth));
    }
}
