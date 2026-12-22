package com.mambesi.action.user;

/** Sign-in refused because the account's email has not been confirmed yet. */
public class EmailNotVerifiedException extends RuntimeException {

    private final String email;

    public EmailNotVerifiedException(String email) {
        super("Please confirm your email address to continue.");
        this.email = email;
    }

    public String getEmail() {
        return email;
    }
}
