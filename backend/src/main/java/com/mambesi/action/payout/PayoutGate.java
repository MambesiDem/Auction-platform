package com.mambesi.action.payout;

import com.mambesi.action.seller.SellerProfile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** The rules a store must meet before we send it money. */
@Component
public class PayoutGate {

    /** The lowest verification level that can be paid. */
    public static final int MIN_LEVEL = 1;

    private final SellerPayoutDetailsRepository details;

    public PayoutGate(SellerPayoutDetailsRepository details) {
        this.details = details;
    }

    @Transactional(readOnly = true)
    public void requirePayable(SellerProfile store) {
        if (store == null) {
            throw new IllegalArgumentException(
                    "This payment is not linked to a seller store, so it cannot be paid out.");
        }
        if (store.getVerificationLevel() < MIN_LEVEL) {
            throw new IllegalArgumentException(
                    store.getDisplayName() + " is not verified yet. Verify the store before paying it out.");
        }
        if (details.findBySellerProfileId(store.getId()).isEmpty()) {
            throw new IllegalArgumentException(
                    store.getDisplayName() + " has not saved its payout details yet.");
        }
    }
}
