package com.mambesi.action.common;

/** Helpers for showing a person's details to someone who does not need all of them. */
public final class Privacy {

    private Privacy() {}

    /**
     * Hides most of an email address, for example "thandi@example.com" becomes "t***@e***.com".
     * A seller can tell their buyers apart without receiving the buyer's full address.
     */
    public static String maskEmail(String email) {
        if (email == null || email.isBlank()) return null;

        String value = email.trim();
        int at = value.indexOf('@');
        if (at < 1 || at == value.length() - 1) return "***";

        String local = value.substring(0, at);
        String domain = value.substring(at + 1);
        int dot = domain.lastIndexOf('.');

        String maskedDomain = dot > 0
                ? domain.charAt(0) + "***" + domain.substring(dot)
                : domain.charAt(0) + "***";

        return local.charAt(0) + "***@" + maskedDomain;
    }
}
