package com.mambesi.action.common;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class PrivacyTest {

    @Test
    void hidesMostOfAnEmailAddress() {
        assertEquals("t***@e***.com", Privacy.maskEmail("thandi@example.com"));
        assertEquals("a***@m***.za", Privacy.maskEmail("a.b@mail.co.za"));
    }

    @Test
    void handlesMissingAndOddValues() {
        assertNull(Privacy.maskEmail(null));
        assertNull(Privacy.maskEmail("  "));
        assertEquals("***", Privacy.maskEmail("not-an-email"));
        assertEquals("***", Privacy.maskEmail("name@"));
    }
}
