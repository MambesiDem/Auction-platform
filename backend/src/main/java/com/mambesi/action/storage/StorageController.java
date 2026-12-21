package com.mambesi.action.storage;

import com.mambesi.action.listing.StockMovement;
import com.mambesi.action.user.User;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

/** Storage areas and the stock kept in them. */
@RestController
@RequestMapping("/api/storage")
public class StorageController {

    public record AreaRequest(UUID branchId, @NotBlank @Size(max = 60) String name) {}

    public record RenameRequest(@NotBlank @Size(max = 60) String name) {}

    public record MoveRequest(
            @NotNull UUID productId,
            @NotNull UUID areaId,
            @NotNull @Min(1) @Max(1000000) Integer quantity,
            @Size(max = 500) String note
    ) {}

    public record AdjustRequest(
            @NotNull UUID productId,
            @NotNull UUID areaId,
            @NotNull @Min(-1000000) @Max(1000000) Integer amount,
            @NotNull StockMovement.Reason reason,
            @Size(max = 500) String note
    ) {}

    public record CountRequest(
            @NotNull UUID productId,
            @NotNull UUID areaId,
            @NotNull @Min(0) @Max(1000000) Integer quantity,
            @NotBlank @Size(max = 500) String note
    ) {}

    private final StorageService storage;

    public StorageController(StorageService storage) {
        this.storage = storage;
    }

    @GetMapping("/overview")
    public StorageService.Overview overview(Authentication authentication) {
        return storage.overview(user(authentication));
    }

    @PostMapping("/areas")
    public StorageService.Overview createArea(@Valid @RequestBody AreaRequest request, Authentication authentication) {
        if (request.branchId() == null) {
            throw new IllegalArgumentException("Choose which branch the storage area is in.");
        }
        return storage.createArea(user(authentication), request.branchId(), request.name());
    }

    @PutMapping("/areas/{id}")
    public StorageService.Overview rename(@PathVariable UUID id, @Valid @RequestBody RenameRequest request,
                                          Authentication authentication) {
        return storage.renameArea(user(authentication), id, request.name());
    }

    @DeleteMapping("/areas/{id}")
    public StorageService.Overview archive(@PathVariable UUID id, Authentication authentication) {
        return storage.archiveArea(user(authentication), id);
    }

    @PostMapping("/move-to-sellable")
    public StorageService.Overview toSellable(@Valid @RequestBody MoveRequest request, Authentication authentication) {
        return storage.moveToSellable(user(authentication), request.productId(), request.areaId(),
                request.quantity(), request.note());
    }

    @PostMapping("/move-to-storage")
    public StorageService.Overview toStorage(@Valid @RequestBody MoveRequest request, Authentication authentication) {
        return storage.moveToStorage(user(authentication), request.productId(), request.areaId(),
                request.quantity(), request.note());
    }

    @PostMapping("/adjust")
    public StorageService.Overview adjust(@Valid @RequestBody AdjustRequest request, Authentication authentication) {
        return storage.adjust(user(authentication), request.productId(), request.areaId(),
                request.amount(), request.reason(), request.note());
    }

    @PostMapping("/stocktake")
    public StorageService.Overview stocktake(@Valid @RequestBody CountRequest request, Authentication authentication) {
        return storage.stocktake(user(authentication), request.productId(), request.areaId(),
                request.quantity(), request.note());
    }

    private static User user(Authentication authentication) {
        return (User) authentication.getPrincipal();
    }
}
