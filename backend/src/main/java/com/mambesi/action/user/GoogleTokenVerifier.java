package com.mambesi.action.user;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.Map;
import java.util.Set;

/**
 * Checks a "Sign in with Google" credential with Google itself and returns the verified profile.
 * Needs google.client-id (the OAuth client ID); without it Google sign-in is off.
 */
@Component
public class GoogleTokenVerifier {

    public record Profile(String email, String name) {}

    private static final Set<String> ISSUERS = Set.of("accounts.google.com", "https://accounts.google.com");

    @Value("${google.client-id:}")
    private String clientId;

    public boolean isConfigured() {
        return clientId != null && !clientId.isBlank();
    }

    public Profile verify(String credential) {
        if (!isConfigured()) {
            throw new IllegalArgumentException("Google sign-in is not available right now.");
        }
        if (credential == null || credential.isBlank()) {
            throw new IllegalArgumentException("Google sign-in failed. Please try again.");
        }

        Map<String, Object> claims;
        try {
            claims = RestClient.create().get()
                    .uri("https://oauth2.googleapis.com/tokeninfo?id_token={token}", credential)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
        } catch (RuntimeException e) {
            throw new IllegalArgumentException("Google sign-in failed. Please try again.");
        }

        if (claims == null
                || !clientId.equals(String.valueOf(claims.get("aud")))
                || !ISSUERS.contains(String.valueOf(claims.get("iss")))
                || !"true".equalsIgnoreCase(String.valueOf(claims.get("email_verified")))
                || claims.get("email") == null) {
            throw new IllegalArgumentException("Google sign-in failed. Please try again.");
        }

        String email = String.valueOf(claims.get("email")).trim().toLowerCase(java.util.Locale.ROOT);
        Object name = claims.get("name");
        return new Profile(email, name == null ? null : String.valueOf(name));
    }
}
