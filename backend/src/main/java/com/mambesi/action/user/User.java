package com.mambesi.action.user;

import jakarta.persistence.*;
import lombok.*;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "users")
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(nullable = false)
    private String fullName;

    @Column(nullable = false)
    private boolean isBanned = false;

    // True for every account that existed before email verification, and for accounts the
    // mailbox of which has been confirmed with a code or a verified Google sign-in.
    @Column(nullable = false)
    private boolean emailVerified = true;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(nullable = false)
    private String password;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Role role;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        this.createdAt = com.mambesi.action.common.AppTime.now();
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public void setRole(Role role) {
        this.role = role;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public UUID getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPassword() {   // <-- make sure this exists
        return password;
    }

    public void setPassword(String password) {  // <-- make sure this exists
        this.password = password;
    }

    public Collection<? extends GrantedAuthority> getAuthorities() {
        if (role == Role.SELLER) {
            // A seller can also shop and bid, so a seller holds both permissions.
            return List.of(
                    new SimpleGrantedAuthority("SELLER"),
                    new SimpleGrantedAuthority("BUYER")
            );
        }
        return List.of(new SimpleGrantedAuthority(role.name()));
    }

    public String getFullName() {
        return fullName;
    }

    public Role getRole() {
        return role;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public boolean isEmailVerified() { return emailVerified; }
    public void setEmailVerified(boolean emailVerified) { this.emailVerified = emailVerified; }

    public boolean isBanned() { return isBanned; }
    public void setBanned(boolean banned) { isBanned = banned; }
}
