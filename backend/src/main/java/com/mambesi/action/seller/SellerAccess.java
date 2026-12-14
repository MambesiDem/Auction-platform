package com.mambesi.action.seller;

import com.mambesi.action.user.User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/** The one place that answers "may this user act for this seller profile?". */
@Service
public class SellerAccess {

    private final SellerMemberRepository members;
    private final ActiveSellerStoreRepository activeStores;

    public SellerAccess(SellerMemberRepository members, ActiveSellerStoreRepository activeStores) {
        this.members = members;
        this.activeStores = activeStores;
    }

    /**
     * The store the user is working in: the one they chose, if they still belong to it,
     * otherwise their oldest. Empty when they belong to no store yet.
     */
    @Transactional(readOnly = true)
    public Optional<UUID> activeProfileId(User user) {
        if (user == null) {
            return Optional.empty();
        }

        List<SellerMember> all = members
                .findByUserIdAndStatusOrderByCreatedAtAsc(user.getId(), SellerMember.Status.ACTIVE);
        if (all.isEmpty()) {
            return Optional.empty();
        }

        Optional<UUID> chosen = activeStores.findById(user.getId())
                .map(ActiveSellerStore::getSellerProfileId)
                .filter(id -> all.stream().anyMatch(m -> m.getSellerProfile().getId().equals(id)));

        return chosen.isPresent() ? chosen : Optional.of(all.get(0).getSellerProfile().getId());
    }

    /** Switches the store the user is working in. They must belong to it. */
    @Transactional
    public UUID setActiveProfile(User user, UUID profileId) {
        if (!isMember(user, profileId)) {
            throw new SecurityException("You are not a member of that store.");
        }

        ActiveSellerStore row = activeStores.findById(user.getId())
                .orElseGet(() -> new ActiveSellerStore(user.getId(), profileId));
        row.setSellerProfileId(profileId);
        activeStores.save(row);
        return profileId;
    }

    /** The store the user is working in, as a set, for every list that is scoped to a store. */
    @Transactional(readOnly = true)
    public Set<UUID> profileIds(User user) {
        return activeProfileId(user).map(Set::of).orElse(Set.of());
    }

    @Transactional(readOnly = true)
    public Optional<SellerMember> membership(User user, UUID profileId) {
        if (user == null || profileId == null) {
            return Optional.empty();
        }

        return members.findByUserIdAndSellerProfileIdAndStatus(
                user.getId(), profileId, SellerMember.Status.ACTIVE);
    }

    public boolean isMember(User user, UUID profileId) {
        return membership(user, profileId).isPresent();
    }

    public void requireListingManager(User user, UUID profileId) {
        boolean allowed = membership(user, profileId)
                .map(member -> member.getRole().canManageListings())
                .orElse(false);

        if (!allowed) {
            throw new SecurityException(
                    "You do not have permission to manage this seller's listings.");
        }
    }

    public void requireFulfiller(User user, UUID profileId) {
        boolean allowed = membership(user, profileId)
                .map(member -> member.getRole().canFulfil())
                .orElse(false);

        if (!allowed) {
            throw new SecurityException(
                    "You do not have permission to fulfil this seller's orders.");
        }
    }
}