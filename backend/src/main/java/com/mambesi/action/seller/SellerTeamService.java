package com.mambesi.action.seller;

import com.mambesi.action.auction.AuctionRepository;
import com.mambesi.action.listing.ProductListingRepository;
import com.mambesi.action.notification.EmailService;
import com.mambesi.action.user.Role;
import com.mambesi.action.user.User;
import com.mambesi.action.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Who works for a store, and what each person may do.
 * Only the owner can add, change or remove people.
 */
@Service
public class SellerTeamService {

    private static final Logger log = LoggerFactory.getLogger(SellerTeamService.class);
    private static final int MAX_TEAM = 25;
    private static final Set<SellerMember.Role> ASSIGNABLE = Set.of(
            SellerMember.Role.ADMINISTRATOR,
            SellerMember.Role.STORE_MANAGER,
            SellerMember.Role.SALES,
            SellerMember.Role.VIEWER);

    public record MemberView(UUID memberId, String name, String email, String role,
                             boolean you, boolean owner, LocalDateTime since) {}

    private final SellerMemberRepository members;
    private final SellerProfileRepository profiles;
    private final UserRepository users;
    private final SellerAccess access;
    private final EmailService email;
    private final ProductListingRepository listings;
    private final AuctionRepository auctions;

    public SellerTeamService(SellerMemberRepository members, SellerProfileRepository profiles,
                             UserRepository users, SellerAccess access, EmailService email,
                             ProductListingRepository listings, AuctionRepository auctions) {
        this.members = members;
        this.profiles = profiles;
        this.users = users;
        this.access = access;
        this.email = email;
        this.listings = listings;
        this.auctions = auctions;
    }

    @Transactional(readOnly = true)
    public List<MemberView> list(User actor, UUID profileId) {
        requireOwner(actor, profileId);
        return views(actor, profileId);
    }

    @Transactional
    public List<MemberView> add(User actor, UUID profileId, String rawEmail, String rawRole) {
        requireOwner(actor, profileId);

        SellerMember.Role role = parseRole(rawRole);
        String address = rawEmail == null ? "" : rawEmail.trim();
        if (address.isEmpty()) {
            throw new IllegalArgumentException("Enter the email address of the person you want to add.");
        }

        User person = users.findByEmail(address)
                .filter(u -> u.getRole() == Role.SELLER)
                .orElseThrow(() -> new IllegalArgumentException(
                        "No seller account was found for that email. Ask them to sign up as a seller first."));

        if (person.getId().equals(actor.getId())) {
            throw new IllegalArgumentException("You are already the owner of this store.");
        }

        SellerProfile profile = profiles.findById(profileId)
                .orElseThrow(() -> new IllegalArgumentException("Store not found."));

        SellerMember existing = members.findBySellerProfileIdAndUserId(profileId, person.getId()).orElse(null);
        if (existing != null && existing.getStatus() == SellerMember.Status.ACTIVE) {
            throw new IllegalArgumentException("That person is already on your team.");
        }

        long active = members.findBySellerProfileIdAndStatusOrderByCreatedAtAsc(
                profileId, SellerMember.Status.ACTIVE).size();
        if (active >= MAX_TEAM) {
            throw new IllegalArgumentException("A store can have at most " + MAX_TEAM + " people on its team.");
        }

        retireOwnEmptyStore(person, profileId);

        if (existing != null) {
            existing.setRole(role);
            existing.setStatus(SellerMember.Status.ACTIVE);
            members.save(existing);
        } else {
            members.save(new SellerMember(profile, person, role));
        }

        tell(person.getEmail(), "You have been added to " + profile.getDisplayName(),
                "You were added to the team at " + profile.getDisplayName() + " on ConnSB as "
                        + label(role) + ".\n\nSign in and open the seller area. You will work inside this store, "
                        + "with the access your role gives you.");

        return views(actor, profileId);
    }

    @Transactional
    public List<MemberView> changeRole(User actor, UUID profileId, UUID memberId, String rawRole) {
        requireOwner(actor, profileId);

        SellerMember member = target(profileId, memberId);
        SellerMember.Role role = parseRole(rawRole);
        if (member.getRole() == role) {
            return views(actor, profileId);
        }

        member.setRole(role);
        members.save(member);

        tell(member.getUser().getEmail(), "Your role changed at " + member.getSellerProfile().getDisplayName(),
                "Your role at " + member.getSellerProfile().getDisplayName() + " is now " + label(role) + ".");

        return views(actor, profileId);
    }

    @Transactional
    public List<MemberView> remove(User actor, UUID profileId, UUID memberId) {
        requireOwner(actor, profileId);

        SellerMember member = target(profileId, memberId);
        member.setStatus(SellerMember.Status.REMOVED);
        members.save(member);

        tell(member.getUser().getEmail(), "You were removed from " + member.getSellerProfile().getDisplayName(),
                "You no longer have access to " + member.getSellerProfile().getDisplayName() + " on ConnSB.");

        return views(actor, profileId);
    }

    // ------------------------------------------------------------------

    private void requireOwner(User actor, UUID profileId) {
        boolean owner = access.membership(actor, profileId)
                .map(m -> m.getRole() == SellerMember.Role.OWNER)
                .orElse(false);
        if (!owner) {
            throw new SecurityException("Only the store owner can manage the team.");
        }
    }

    /** An active, non-owner member of this store. */
    private SellerMember target(UUID profileId, UUID memberId) {
        SellerMember member = members.findById(memberId)
                .filter(m -> m.getSellerProfile().getId().equals(profileId))
                .filter(m -> m.getStatus() == SellerMember.Status.ACTIVE)
                .orElseThrow(() -> new IllegalArgumentException("Team member not found."));
        if (member.getRole() == SellerMember.Role.OWNER) {
            throw new IllegalArgumentException("The owner cannot be changed or removed.");
        }
        return member;
    }

    /**
     * Staff work inside one store only. If the person has an untouched store of their own
     * (the empty one every seller account starts with) it is closed. If they run a real store,
     * or already work for another one, they cannot be added.
     */
    private void retireOwnEmptyStore(User person, UUID joiningProfileId) {
        List<SellerMember> others = members
                .findByUserIdAndStatusOrderByCreatedAtAsc(person.getId(), SellerMember.Status.ACTIVE)
                .stream()
                .filter(m -> !m.getSellerProfile().getId().equals(joiningProfileId))
                .toList();

        for (SellerMember other : others) {
            UUID otherId = other.getSellerProfile().getId();
            if (other.getRole() != SellerMember.Role.OWNER) {
                throw new IllegalArgumentException(
                        "That person already works for another store. Staff can belong to one store only.");
            }
            boolean hasTeam = members.findBySellerProfileIdAndStatusOrderByCreatedAtAsc(
                    otherId, SellerMember.Status.ACTIVE).size() > 1;
            boolean hasProducts = listings.findBySellerProfileIdIn(List.of(otherId), PageRequest.of(0, 1))
                    .hasContent();
            boolean hasAuctions = !auctions.findBySellerProfileIdInOrderByStartTimeDesc(
                    List.of(otherId), PageRequest.of(0, 1)).isEmpty();
            if (hasTeam || hasProducts || hasAuctions) {
                throw new IllegalArgumentException(
                        "That person already runs their own store. Staff can belong to one store only.");
            }
        }

        for (SellerMember other : others) {
            other.setStatus(SellerMember.Status.REMOVED);
            members.save(other);
            SellerProfile closed = other.getSellerProfile();
            closed.setStatus(SellerProfile.Status.SUSPENDED);
            profiles.save(closed);
        }
    }

    private SellerMember.Role parseRole(String raw) {
        try {
            SellerMember.Role role = SellerMember.Role.valueOf(raw == null ? "" : raw.trim().toUpperCase());
            if (ASSIGNABLE.contains(role)) {
                return role;
            }
        } catch (IllegalArgumentException ignored) {
            // falls through to the message below
        }
        throw new IllegalArgumentException("Choose a role for this person.");
    }

    private List<MemberView> views(User actor, UUID profileId) {
        return members.findBySellerProfileIdAndStatusOrderByCreatedAtAsc(profileId, SellerMember.Status.ACTIVE)
                .stream()
                .map(m -> new MemberView(
                        m.getId(),
                        m.getUser().getFullName(),
                        m.getUser().getEmail(),
                        m.getRole().name(),
                        m.getUser().getId().equals(actor.getId()),
                        m.getRole() == SellerMember.Role.OWNER,
                        m.getCreatedAt()))
                .toList();
    }

    static String label(SellerMember.Role role) {
        return switch (role) {
            case OWNER -> "the owner";
            case ADMINISTRATOR -> "an administrator";
            case STORE_MANAGER -> "a store manager";
            case SALES -> "sales staff";
            case VIEWER -> "a viewer (view only)";
        };
    }

    /** An email problem must never undo a team change. */
    private void tell(String to, String subject, String body) {
        try {
            email.sendEmail(to, subject, body);
        } catch (RuntimeException e) {
            log.warn("Could not email {} about a team change: {}", to, e.getMessage());
        }
    }
}
