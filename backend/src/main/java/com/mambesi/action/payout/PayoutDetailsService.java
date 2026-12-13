package com.mambesi.action.payout;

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
public class PayoutDetailsService {

    /** What the seller sees: the account number is always hidden except the last four digits. */
    public record SellerView(boolean saved, boolean canEdit, String bankName, String accountHolder,
                             String accountType, String accountNumberMasked, String branchCode,
                             LocalDateTime updatedAt) {}

    /** What an administrator sees when making a payout. */
    public record AdminView(UUID sellerProfileId, String storeName, String ownerEmail, String bankName,
                            String accountHolder, String accountType, String accountNumber,
                            String branchCode, LocalDateTime updatedAt) {}

    public record Input(String bankName, String accountHolder, String accountType,
                        String accountNumber, String branchCode) {}

    private final SellerPayoutDetailsRepository details;
    private final SellerProfileRepository profiles;
    private final SellerMemberRepository members;
    private final SellerAccess access;
    private final EmailService email;

    public PayoutDetailsService(SellerPayoutDetailsRepository details, SellerProfileRepository profiles,
                                SellerMemberRepository members, SellerAccess access, EmailService email) {
        this.details = details;
        this.profiles = profiles;
        this.members = members;
        this.access = access;
        this.email = email;
    }

    public static String mask(String accountNumber) {
        if (accountNumber == null || accountNumber.isEmpty()) return "";
        int keep = Math.min(4, accountNumber.length());
        return "*".repeat(Math.max(0, accountNumber.length() - keep))
                + accountNumber.substring(accountNumber.length() - keep);
    }

    private boolean isOwner(User user, UUID profileId) {
        return access.membership(user, profileId)
                .map(m -> m.getRole() == SellerMember.Role.OWNER)
                .orElse(false);
    }

    @Transactional(readOnly = true)
    public SellerView view(User user, UUID profileId) {
        if (!access.isMember(user, profileId)) {
            throw new SecurityException("You are not a member of this store.");
        }
        boolean canEdit = isOwner(user, profileId);
        // Only the owner may see even the masked details.
        if (!canEdit) {
            return new SellerView(false, false, null, null, null, null, null, null);
        }
        return details.findBySellerProfileId(profileId)
                .map(d -> toSellerView(d, true))
                .orElse(new SellerView(false, true, null, null, null, null, null, null));
    }

    private SellerView toSellerView(SellerPayoutDetails d, boolean canEdit) {
        return new SellerView(true, canEdit, d.getBankName(), d.getAccountHolder(),
                d.getAccountType().name(), mask(d.getAccountNumber()), d.getBranchCode(), d.getUpdatedAt());
    }

    @Transactional
    public SellerView save(User user, UUID profileId, Input in) {
        if (!isOwner(user, profileId)) {
            throw new SecurityException("Only the store owner can change payout details.");
        }
        String bank = clean(in.bankName());
        String holder = clean(in.accountHolder());
        String number = digits(in.accountNumber());
        String branch = digits(in.branchCode());
        if (bank.length() < 2 || bank.length() > 80) throw new IllegalArgumentException("Enter the bank name.");
        if (holder.length() < 2 || holder.length() > 120) throw new IllegalArgumentException("Enter the account holder's name.");
        if (number.length() < 6 || number.length() > 16) throw new IllegalArgumentException("The account number should be 6 to 16 digits.");
        if (branch.length() != 6) throw new IllegalArgumentException("The branch code should be 6 digits.");
        SellerPayoutDetails.AccountType type;
        try {
            type = SellerPayoutDetails.AccountType.valueOf(in.accountType() == null ? "" : in.accountType().trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Choose an account type.");
        }

        SellerProfile profile = profiles.findById(profileId)
                .orElseThrow(() -> new IllegalArgumentException("Store not found."));
        boolean existed = true;
        SellerPayoutDetails d = details.findBySellerProfileId(profileId).orElse(null);
        if (d == null) {
            existed = false;
            d = new SellerPayoutDetails();
            d.setSellerProfile(profile);
        }
        d.setBankName(bank);
        d.setAccountHolder(holder);
        d.setAccountType(type);
        d.setAccountNumber(number);
        d.setBranchCode(branch);
        d.setUpdatedBy(user.getEmail());
        d = details.save(d);

        if (existed) {
            // A changed account is the classic way to steal earnings, so the owner is told.
            String to = user.getEmail();
            String store = profile.getDisplayName();
            String masked = mask(number);
            email.sendEmail(to, "Your payout details were changed",
                    "The payout details for " + store + " were changed. Payouts will now go to the "
                            + bank + " account ending " + masked.substring(masked.length() - 4)
                            + ".\n\nIf this was not you, change your password and contact support straight away.");
        }
        return toSellerView(d, true);
    }

    @Transactional(readOnly = true)
    public List<AdminView> adminList() {
        return details.findAllByOrderByUpdatedAtDesc().stream().map(d -> {
            UUID pid = d.getSellerProfile().getId();
            String owner = members.findBySellerProfileIdAndRoleAndStatus(
                            pid, SellerMember.Role.OWNER, SellerMember.Status.ACTIVE)
                    .stream().findFirst().map(m -> m.getUser().getEmail()).orElse("");
            return new AdminView(pid, d.getSellerProfile().getDisplayName(), owner, d.getBankName(),
                    d.getAccountHolder(), d.getAccountType().name(), d.getAccountNumber(),
                    d.getBranchCode(), d.getUpdatedAt());
        }).toList();
    }

    private static String clean(String s) { return s == null ? "" : s.trim().replaceAll("\\s+", " "); }

    private static String digits(String s) { return s == null ? "" : s.replaceAll("[\\s-]", ""); }
}
