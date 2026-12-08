package com.mambesi.action.seller;

import com.mambesi.action.common.AppTime;
import com.mambesi.action.user.User;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

/** Following a store, reporting a store, and the administrator's review of reports. */
@Service
public class SellerEngagementService {

    static final int MAX_REPORTS_PER_DAY = 5;
    static final int MAX_NOTE = 1000;

    public record FollowState(boolean following, long followers) {}

    public record FollowedStore(UUID id, String slug, String displayName, String sellerType) {}

    public record ReportView(UUID id, String sellerSlug, String sellerName, String reporterEmail,
                             String reason, String details, String status, String adminNote,
                             String resolvedBy, java.time.LocalDateTime createdAt,
                             java.time.LocalDateTime resolvedAt, long openReportsAboutSeller) {}

    private final SellerProfileRepository profiles;
    private final SellerFollowRepository follows;
    private final SellerReportRepository reports;
    private final SellerAccess access;

    public SellerEngagementService(SellerProfileRepository profiles,
                                   SellerFollowRepository follows,
                                   SellerReportRepository reports,
                                   SellerAccess access) {
        this.profiles = profiles;
        this.follows = follows;
        this.reports = reports;
        this.access = access;
    }

    // ------------------------------------------------------------------
    // Following
    // ------------------------------------------------------------------

    @Transactional(readOnly = true)
    public FollowState followState(User user, String slug) {
        SellerProfile profile = activeProfile(slug);
        return state(user, profile);
    }

    @Transactional
    public FollowState follow(User user, String slug) {
        SellerProfile profile = activeProfile(slug);
        rejectOwnStore(user, profile, "You cannot follow your own store.");

        if (!follows.existsBySellerProfileIdAndUserId(profile.getId(), user.getId())) {
            follows.save(new SellerFollow(profile, user));
        }
        return state(user, profile);
    }

    @Transactional
    public FollowState unfollow(User user, String slug) {
        SellerProfile profile = activeProfile(slug);
        follows.findBySellerProfileIdAndUserId(profile.getId(), user.getId())
                .ifPresent(follows::delete);
        return state(user, profile);
    }

    @Transactional(readOnly = true)
    public List<FollowedStore> followedBy(User user) {
        return follows.findByUserIdOrderByCreatedAtDesc(user.getId()).stream()
                .map(SellerFollow::getSellerProfile)
                .filter(p -> p.getStatus() == SellerProfile.Status.ACTIVE)
                .map(p -> new FollowedStore(p.getId(), p.getSlug(), p.getDisplayName(),
                        p.getSellerType().name()))
                .toList();
    }

    public long followerCount(UUID profileId) {
        return follows.countBySellerProfileId(profileId);
    }

    private FollowState state(User user, SellerProfile profile) {
        return new FollowState(
                follows.existsBySellerProfileIdAndUserId(profile.getId(), user.getId()),
                follows.countBySellerProfileId(profile.getId()));
    }

    // ------------------------------------------------------------------
    // Reporting
    // ------------------------------------------------------------------

    @Transactional
    public void report(User user, String slug, String reasonText, String details) {
        SellerProfile profile = activeProfile(slug);
        rejectOwnStore(user, profile, "You cannot report your own store.");

        SellerReport.Reason reason = parseReason(reasonText);
        String cleaned = details == null ? "" : details.trim();

        if (cleaned.length() > 1000) {
            throw new IllegalArgumentException("Details can be at most 1000 characters.");
        }
        if (reason == SellerReport.Reason.OTHER && cleaned.length() < 10) {
            throw new IllegalArgumentException(
                    "Please describe the problem in at least 10 characters.");
        }
        if (reports.existsBySellerProfileIdAndReporterIdAndStatus(
                profile.getId(), user.getId(), SellerReport.Status.OPEN)) {
            throw new IllegalArgumentException(
                    "You already have an open report about this store. We will review it soon.");
        }
        if (reports.countByReporterIdAndCreatedAtAfter(
                user.getId(), AppTime.now().minusHours(24)) >= MAX_REPORTS_PER_DAY) {
            throw new IllegalArgumentException(
                    "You have sent several reports today. Please try again tomorrow.");
        }

        SellerReport report = new SellerReport();
        report.setSellerProfile(profile);
        report.setReporter(user);
        report.setReason(reason);
        report.setDetails(cleaned.isEmpty() ? null : cleaned);
        reports.save(report);
    }

    // ------------------------------------------------------------------
    // Administrator review
    // ------------------------------------------------------------------

    @Transactional(readOnly = true)
    public List<ReportView> listReports(String statusText) {
        PageRequest page = PageRequest.of(0, 100);
        List<SellerReport> rows = (statusText == null || statusText.isBlank())
                ? reports.findAllByOrderByCreatedAtDesc(page)
                : reports.findByStatusOrderByCreatedAtDesc(parseStatus(statusText), page);
        return rows.stream().map(this::view).toList();
    }

    @Transactional
    public ReportView resolve(User admin, UUID id, String statusText, String note) {
        SellerReport report = reports.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Report not found"));

        SellerReport.Status status = parseStatus(statusText);
        if (status == SellerReport.Status.OPEN) {
            throw new IllegalArgumentException("Choose DISMISSED or ACTION_TAKEN.");
        }
        String cleaned = note == null ? "" : note.trim();
        if (cleaned.length() > MAX_NOTE) {
            throw new IllegalArgumentException("The note can be at most 1000 characters.");
        }

        report.setStatus(status);
        report.setAdminNote(cleaned.isEmpty() ? null : cleaned);
        report.setResolvedBy(admin.getEmail());
        report.setResolvedAt(AppTime.now());
        reports.save(report);
        return view(report);
    }

    private ReportView view(SellerReport r) {
        SellerProfile p = r.getSellerProfile();
        return new ReportView(r.getId(), p.getSlug(), p.getDisplayName(),
                r.getReporter().getEmail(), r.getReason().name(), r.getDetails(),
                r.getStatus().name(), r.getAdminNote(), r.getResolvedBy(),
                r.getCreatedAt(), r.getResolvedAt(),
                reports.countBySellerProfileIdAndStatus(p.getId(), SellerReport.Status.OPEN));
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    private SellerProfile activeProfile(String slug) {
        return profiles.findBySlugAndStatus(slug, SellerProfile.Status.ACTIVE)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Seller not found"));
    }

    private void rejectOwnStore(User user, SellerProfile profile, String message) {
        if (access.isMember(user, profile.getId())) {
            throw new IllegalArgumentException(message);
        }
    }

    private SellerReport.Reason parseReason(String value) {
        try {
            return SellerReport.Reason.valueOf(value == null ? "" : value.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Choose a reason for the report.");
        }
    }

    private SellerReport.Status parseStatus(String value) {
        try {
            return SellerReport.Status.valueOf(value == null ? "" : value.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Unknown status.");
        }
    }
}
