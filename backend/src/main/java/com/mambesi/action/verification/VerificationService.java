package com.mambesi.action.verification;

import com.mambesi.action.common.AppTime;
import com.mambesi.action.notification.EmailService;
import com.mambesi.action.seller.SellerAccess;
import com.mambesi.action.seller.SellerMember;
import com.mambesi.action.seller.SellerMemberRepository;
import com.mambesi.action.seller.SellerProfile;
import com.mambesi.action.seller.SellerProfileRepository;
import com.mambesi.action.user.User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class VerificationService {

    public record Input(String kind, String legalName, String registrationNumber, String contactPhone) {}

    public record View(UUID id, String status, String kind, String legalName, String registrationNumber,
                       String contactPhone, String reviewNote, LocalDateTime createdAt, LocalDateTime reviewedAt) {}

    public record SellerView(int verificationLevel, boolean canRequest, View latest) {}

    public record AdminView(UUID id, UUID sellerProfileId, String storeName, String ownerEmail, String kind,
                            String legalName, String registrationNumber, String contactPhone,
                            LocalDateTime createdAt) {}

    private final VerificationRequestRepository requests;
    private final SellerProfileRepository profiles;
    private final SellerMemberRepository members;
    private final SellerAccess access;
    private final EmailService email;

    public VerificationService(VerificationRequestRepository requests, SellerProfileRepository profiles,
                               SellerMemberRepository members, SellerAccess access, EmailService email) {
        this.requests = requests;
        this.profiles = profiles;
        this.members = members;
        this.access = access;
        this.email = email;
    }

    private boolean isOwner(User user, UUID profileId) {
        return access.membership(user, profileId).map(m -> m.getRole() == SellerMember.Role.OWNER).orElse(false);
    }

    private static View toView(VerificationRequest r) {
        return new View(r.getId(), r.getStatus().name(), r.getKind().name(), r.getLegalName(),
                r.getRegistrationNumber(), r.getContactPhone(), r.getReviewNote(), r.getCreatedAt(), r.getReviewedAt());
    }

    @Transactional(readOnly = true)
    public SellerView mine(User user, UUID profileId) {
        if (!isOwner(user, profileId)) throw new SecurityException("Only the store owner can manage verification.");
        SellerProfile profile = profiles.findById(profileId).orElseThrow(() -> new IllegalArgumentException("Store not found."));
        View latest = requests.findFirstBySellerProfileIdOrderByCreatedAtDesc(profileId).map(VerificationService::toView).orElse(null);
        boolean pending = latest != null && latest.status().equals("PENDING");
        return new SellerView(profile.getVerificationLevel(), !pending && profile.getVerificationLevel() < 2, latest);
    }

    @Transactional
    public SellerView submit(User user, UUID profileId, Input in) {
        if (!isOwner(user, profileId)) throw new SecurityException("Only the store owner can request verification.");
        SellerProfile profile = profiles.findById(profileId).orElseThrow(() -> new IllegalArgumentException("Store not found."));
        VerificationRequest.Kind kind;
        try {
            kind = VerificationRequest.Kind.valueOf(in.kind() == null ? "" : in.kind().trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Choose identity or business verification.");
        }
        String name = in.legalName() == null ? "" : in.legalName().trim().replaceAll("\\s+", " ");
        String phone = in.contactPhone() == null ? "" : in.contactPhone().trim();
        String reg = in.registrationNumber() == null ? "" : in.registrationNumber().trim();
        if (name.length() < 2 || name.length() > 150) throw new IllegalArgumentException("Enter your full legal name or the registered business name.");
        if (phone.replaceAll("[^0-9]", "").length() < 9 || phone.length() > 30) throw new IllegalArgumentException("Enter a phone number we can reach you on.");
        if (kind == VerificationRequest.Kind.BUSINESS && (reg.length() < 4 || reg.length() > 40)) {
            throw new IllegalArgumentException("Enter the business registration number.");
        }
        if (kind == VerificationRequest.Kind.IDENTITY) reg = "";
        int target = kind == VerificationRequest.Kind.IDENTITY ? 1 : 2;
        if (profile.getVerificationLevel() >= target) throw new IllegalArgumentException("This store already has that level of verification.");
        if (requests.existsBySellerProfileIdAndStatus(profileId, VerificationRequest.Status.PENDING)) {
            throw new IllegalArgumentException("You already have a request waiting for review.");
        }
        VerificationRequest r = new VerificationRequest();
        r.setSellerProfile(profile);
        r.setKind(kind);
        r.setLegalName(name);
        r.setRegistrationNumber(reg.isEmpty() ? null : reg);
        r.setContactPhone(phone);
        r.setRequestedBy(user.getEmail());
        requests.save(r);
        return mine(user, profileId);
    }

    @Transactional(readOnly = true)
    public List<AdminView> pending() {
        return requests.findByStatusOrderByCreatedAtAsc(VerificationRequest.Status.PENDING).stream().map(r -> {
            UUID pid = r.getSellerProfile().getId();
            String owner = members.findBySellerProfileIdAndRoleAndStatus(pid, SellerMember.Role.OWNER, SellerMember.Status.ACTIVE)
                    .stream().findFirst().map(m -> m.getUser().getEmail()).orElse("");
            return new AdminView(r.getId(), pid, r.getSellerProfile().getDisplayName(), owner, r.getKind().name(),
                    r.getLegalName(), r.getRegistrationNumber(), r.getContactPhone(), r.getCreatedAt());
        }).toList();
    }

    @Transactional
    public void review(User admin, UUID id, boolean approve, String note) {
        VerificationRequest r = requests.findById(id).orElseThrow(() -> new IllegalArgumentException("Request not found."));
        if (r.getStatus() != VerificationRequest.Status.PENDING) throw new IllegalArgumentException("This request was already reviewed.");
        String cleaned = note == null ? "" : note.trim();
        if (!approve && cleaned.isEmpty()) throw new IllegalArgumentException("Say why the request was declined, so the seller knows what to fix.");
        if (cleaned.length() > 500) throw new IllegalArgumentException("Keep the note under 500 characters.");
        r.setStatus(approve ? VerificationRequest.Status.APPROVED : VerificationRequest.Status.REJECTED);
        r.setReviewNote(cleaned.isEmpty() ? null : cleaned);
        r.setReviewedBy(admin.getEmail());
        r.setReviewedAt(AppTime.now());
        SellerProfile profile = r.getSellerProfile();
        if (approve) {
            int target = r.getKind() == VerificationRequest.Kind.IDENTITY ? 1 : 2;
            profile.setVerificationLevel(Math.max(profile.getVerificationLevel(), target));
            profiles.save(profile);
        }
        String to = r.getRequestedBy();
        if (to != null) {
            email.sendEmail(to, approve ? "Your store is verified" : "Your verification request was declined",
                    approve
                            ? profile.getDisplayName() + " is now verified. Buyers will see the verified badge on your store and listings."
                            : "We could not verify " + profile.getDisplayName() + ". Reason: " + cleaned
                                    + "\n\nYou can fix this and send a new request from your Store profile.");
        }
    }
}
