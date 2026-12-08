package com.mambesi.action.seller;

import com.mambesi.action.user.User;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
public class SellerEngagementController {

    public record ReportRequest(@NotBlank String reason, @Size(max = 1000) String details) {}

    public record ResolveRequest(@NotBlank String status, @Size(max = 1000) String note) {}

    private final SellerEngagementService service;

    public SellerEngagementController(SellerEngagementService service) {
        this.service = service;
    }

    @GetMapping("/api/sellers/{slug}/follow")
    public SellerEngagementService.FollowState state(@PathVariable String slug,
                                                     Authentication authentication) {
        return service.followState(user(authentication), slug);
    }

    @PostMapping("/api/sellers/{slug}/follow")
    public SellerEngagementService.FollowState follow(@PathVariable String slug,
                                                      Authentication authentication) {
        return service.follow(user(authentication), slug);
    }

    @DeleteMapping("/api/sellers/{slug}/follow")
    public SellerEngagementService.FollowState unfollow(@PathVariable String slug,
                                                        Authentication authentication) {
        return service.unfollow(user(authentication), slug);
    }

    @GetMapping("/api/sellers/following")
    public List<SellerEngagementService.FollowedStore> following(Authentication authentication) {
        return service.followedBy(user(authentication));
    }

    @PostMapping("/api/sellers/{slug}/report")
    @ResponseStatus(HttpStatus.CREATED)
    public void report(@PathVariable String slug,
                       @Valid @RequestBody ReportRequest request,
                       Authentication authentication) {
        service.report(user(authentication), slug, request.reason(), request.details());
    }

    @GetMapping("/api/admin/seller-reports")
    public List<SellerEngagementService.ReportView> reports(
            @RequestParam(required = false) String status) {
        return service.listReports(status);
    }

    @PutMapping("/api/admin/seller-reports/{id}")
    public SellerEngagementService.ReportView resolve(@PathVariable UUID id,
                                                      @Valid @RequestBody ResolveRequest request,
                                                      Authentication authentication) {
        return service.resolve(user(authentication), id, request.status(), request.note());
    }

    private User user(Authentication authentication) {
        return (User) authentication.getPrincipal();
    }
}
