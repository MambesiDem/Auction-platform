package com.mambesi.action.driver;

import com.mambesi.action.notification.EmailService;
import com.mambesi.action.user.Role;
import com.mambesi.action.user.User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class DriverService {

    /** What the driver sees. The account number is hidden except the last four digits. */
    public record View(boolean applied, String status, String reviewNote, String vehicleType,
                       String vehicleDescription, String plateNumber, String serviceArea, String contactPhone,
                       boolean payoutSaved, String bankName, String accountHolder, String accountType,
                       String accountNumberMasked, String branchCode) {}

    /** What an administrator sees when reviewing or paying a driver. */
    public record AdminView(UUID id, String name, String email, String status, String reviewNote,
                            String vehicleType, String vehicleDescription, String plateNumber,
                            String serviceArea, String contactPhone, boolean payoutSaved, String bankName,
                            String accountHolder, String accountType, String accountNumber, String branchCode,
                            LocalDateTime createdAt, LocalDateTime reviewedAt, String reviewedBy) {}

    public record ProfileInput(String vehicleType, String vehicleDescription, String plateNumber,
                               String serviceArea, String contactPhone) {}

    public record PayoutInput(String bankName, String accountHolder, String accountType,
                              String accountNumber, String branchCode) {}

    public record Decision(String decision, String note) {}

    private final DriverProfileRepository profiles;
    private final EmailService email;

    public DriverService(DriverProfileRepository profiles, EmailService email) {
        this.profiles = profiles;
        this.email = email;
    }

    public static String mask(String accountNumber) {
        if (accountNumber == null || accountNumber.isEmpty()) return "";
        int keep = Math.min(4, accountNumber.length());
        return "*".repeat(Math.max(0, accountNumber.length() - keep))
                + accountNumber.substring(accountNumber.length() - keep);
    }

    @Transactional(readOnly = true)
    public boolean isApproved(String email) {
        return profiles.existsByUserEmailAndStatus(email, DriverProfile.Status.APPROVED);
    }

    @Transactional(readOnly = true)
    public View view(User user) {
        requireDriver(user);
        return profiles.findByUserEmail(user.getEmail()).map(this::toView).orElse(emptyView());
    }

    private static View emptyView() {
        return new View(false, "NONE", null, null, null, null, null, null, false, null, null, null, null, null);
    }

    private View toView(DriverProfile p) {
        return new View(true, p.getStatus().name(), p.getReviewNote(),
                p.getVehicleType() == null ? null : p.getVehicleType().name(),
                p.getVehicleDescription(), p.getPlateNumber(), p.getServiceArea(), p.getContactPhone(),
                p.hasPayoutDetails(), p.getBankName(), p.getAccountHolder(), p.getAccountType(),
                mask(p.getAccountNumber()), p.getBranchCode());
    }

    /**
     * A new driver applies; a rejected driver may apply again; an approved or pending driver may fix their details.
     * A suspended driver cannot change anything until an administrator lifts the suspension.
     */
    @Transactional
    public View saveProfile(User user, ProfileInput in) {
        requireDriver(user);
        DriverProfile.VehicleType type;
        try {
            type = DriverProfile.VehicleType.valueOf(in.vehicleType() == null ? "" : in.vehicleType().trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Choose your vehicle type.");
        }
        String description = clean(in.vehicleDescription());
        String plate = clean(in.plateNumber()).toUpperCase();
        String area = clean(in.serviceArea());
        String phone = clean(in.contactPhone()).replaceAll("[\\s-]", "");
        if (description.length() < 2 || description.length() > 80) {
            throw new IllegalArgumentException("Describe your vehicle, for example: White Toyota Hilux.");
        }
        if (plate.length() > 12) throw new IllegalArgumentException("The number plate is too long.");
        if (area.length() < 2 || area.length() > 100) {
            throw new IllegalArgumentException("Enter the area where you can deliver, for example: Cape Town southern suburbs.");
        }
        if (!phone.matches("\\+?\\d{9,15}")) {
            throw new IllegalArgumentException("Enter a phone number with 9 to 15 digits.");
        }

        DriverProfile p = profiles.findByUserEmail(user.getEmail()).orElse(null);
        if (p == null) {
            p = new DriverProfile();
            p.setUser(user);
        } else if (p.getStatus() == DriverProfile.Status.SUSPENDED) {
            throw new IllegalArgumentException("Your driver account is suspended. Contact support.");
        } else if (p.getStatus() == DriverProfile.Status.REJECTED) {
            // Sending the details again counts as a new application.
            p.setStatus(DriverProfile.Status.PENDING);
            p.setReviewNote(null);
            p.setReviewedBy(null);
            p.setReviewedAt(null);
        }
        p.setVehicleType(type);
        p.setVehicleDescription(description);
        p.setPlateNumber(plate.isEmpty() ? null : plate);
        p.setServiceArea(area);
        p.setContactPhone(phone);
        return toView(profiles.save(p));
    }

    @Transactional
    public View savePayout(User user, PayoutInput in) {
        requireDriver(user);
        DriverProfile p = profiles.findByUserEmail(user.getEmail())
                .orElseThrow(() -> new IllegalArgumentException("Send your driver details first."));
        String bank = clean(in.bankName());
        String holder = clean(in.accountHolder());
        String number = digits(in.accountNumber());
        String branch = digits(in.branchCode());
        if (bank.length() < 2 || bank.length() > 80) throw new IllegalArgumentException("Enter the bank name.");
        if (holder.length() < 2 || holder.length() > 120) throw new IllegalArgumentException("Enter the account holder's name.");
        if (number.length() < 6 || number.length() > 16) throw new IllegalArgumentException("The account number should be 6 to 16 digits.");
        if (branch.length() != 6) throw new IllegalArgumentException("The branch code should be 6 digits.");
        String type = in.accountType() == null ? "" : in.accountType().trim().toUpperCase();
        if (!List.of("CHEQUE", "SAVINGS", "BUSINESS").contains(type)) {
            throw new IllegalArgumentException("Choose an account type.");
        }
        boolean existed = p.hasPayoutDetails();
        p.setBankName(bank);
        p.setAccountHolder(holder);
        p.setAccountType(type);
        p.setAccountNumber(number);
        p.setBranchCode(branch);
        p = profiles.save(p);

        if (existed) {
            // A changed account is the classic way to steal earnings, so the driver is told.
            String masked = mask(number);
            email.sendEmail(user.getEmail(), "Your payout details were changed",
                    "The payout details on your driver account were changed. Earnings will now go to the "
                            + bank + " account ending " + masked.substring(masked.length() - 4)
                            + ".\n\nIf this was not you, change your password and contact support straight away.");
        }
        return toView(p);
    }

    // ---- Administrators ----

    @Transactional(readOnly = true)
    public List<AdminView> adminList(String status) {
        List<DriverProfile> list;
        if (status == null || status.isBlank() || status.equalsIgnoreCase("ALL")) {
            list = profiles.findAllByOrderByCreatedAtDesc();
        } else {
            DriverProfile.Status s;
            try {
                s = DriverProfile.Status.valueOf(status.trim().toUpperCase());
            } catch (IllegalArgumentException e) {
                throw new IllegalArgumentException("Unknown status.");
            }
            list = profiles.findByStatusOrderByCreatedAtAsc(s);
        }
        return list.stream().map(this::toAdminView).toList();
    }

    private AdminView toAdminView(DriverProfile p) {
        User u = p.getUser();
        return new AdminView(p.getId(), u.getFullName(), u.getEmail(), p.getStatus().name(), p.getReviewNote(),
                p.getVehicleType() == null ? null : p.getVehicleType().name(),
                p.getVehicleDescription(), p.getPlateNumber(), p.getServiceArea(), p.getContactPhone(),
                p.hasPayoutDetails(), p.getBankName(), p.getAccountHolder(), p.getAccountType(),
                p.getAccountNumber(), p.getBranchCode(), p.getCreatedAt(), p.getReviewedAt(), p.getReviewedBy());
    }

    @Transactional
    public AdminView decide(UUID id, Decision in, String adminEmail) {
        DriverProfile p = profiles.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Driver not found."));
        String action = in.decision() == null ? "" : in.decision().trim().toUpperCase();
        String note = clean(in.note());
        if (note.length() > 500) throw new IllegalArgumentException("The note is too long.");

        DriverProfile.Status next;
        switch (action) {
            case "APPROVE" -> {
                if (p.getVehicleType() == null || p.getContactPhone() == null) {
                    throw new IllegalArgumentException("This driver has not sent their details yet.");
                }
                if (p.getUser().isBanned()) throw new IllegalArgumentException("This account is banned.");
                next = DriverProfile.Status.APPROVED;
            }
            case "REJECT" -> {
                if (note.isEmpty()) throw new IllegalArgumentException("Tell the driver why, so they can fix it.");
                next = DriverProfile.Status.REJECTED;
            }
            case "SUSPEND" -> {
                if (note.isEmpty()) throw new IllegalArgumentException("Write the reason for the suspension.");
                next = DriverProfile.Status.SUSPENDED;
            }
            default -> throw new IllegalArgumentException("Choose approve, reject or suspend.");
        }
        p.setStatus(next);
        p.setReviewNote(note.isEmpty() ? null : note);
        p.setReviewedBy(adminEmail);
        p.setReviewedAt(com.mambesi.action.common.AppTime.now());
        p = profiles.save(p);

        String to = p.getUser().getEmail();
        switch (next) {
            case APPROVED -> email.sendEmail(to, "You are approved to deliver",
                    "Your driver application was approved. You can now see and accept delivery jobs.");
            case REJECTED -> email.sendEmail(to, "Your driver application needs changes",
                    "We could not approve your driver application yet.\n\nReason: " + note
                            + "\n\nUpdate your details on your driver profile and send them again.");
            default -> email.sendEmail(to, "Your driver account was suspended",
                    "Your driver account was suspended.\n\nReason: " + note
                            + "\n\nContact support if you think this is a mistake.");
        }
        return toAdminView(p);
    }

    private static void requireDriver(User user) {
        if (user == null || user.getRole() != Role.DRIVER) {
            throw new SecurityException("Only drivers can use this.");
        }
    }

    private static String clean(String s) { return s == null ? "" : s.trim().replaceAll("\\s+", " "); }

    private static String digits(String s) { return s == null ? "" : s.replaceAll("[\\s-]", ""); }
}
