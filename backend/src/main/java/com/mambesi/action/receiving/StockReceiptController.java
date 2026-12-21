package com.mambesi.action.receiving;

import com.mambesi.action.user.User;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.data.domain.Page;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/stock-receipts")
public class StockReceiptController {

    public record LineRequest(
            @NotNull UUID productId,
            @NotNull @Min(1) @Max(1000000) Integer quantity,
            // What one unit cost. Optional.
            @DecimalMin("0") @DecimalMax("1000000") BigDecimal unitCost
    ) {}

    public record ReceiptRequest(
            @NotBlank @Size(max = 64) String requestKey,
            UUID branchId,
            @NotNull StockReceipt.Source source,
            @Size(max = 150) String supplierName,
            @Size(max = 100) String reference,
            @Size(max = 500) String note,
            @NotEmpty @Size(max = 50) List<@Valid LineRequest> lines,
            // Optional. When set, the stock goes into this storage area and is not for sale yet.
            UUID storageAreaId
    ) {}

    public record ReverseRequest(@NotBlank @Size(max = 500) String reason) {}

    public record LineView(UUID productId, String title, int quantity, BigDecimal unitCost) {}

    public record ReceiptView(UUID id, String receiptNumber, StockReceipt.Status status,
                              StockReceipt.Source source, String supplierName, String reference,
                              String note, UUID branchId, String receivedBy, LocalDateTime createdAt,
                              LocalDateTime reversedAt, String reverseReason, List<LineView> lines,
                              UUID storageAreaId) {}

    private final StockReceiptService service;

    public StockReceiptController(StockReceiptService service) {
        this.service = service;
    }

    @PostMapping
    public ReceiptView record(@Valid @RequestBody ReceiptRequest request, Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        List<StockReceiptService.LineInput> lines = request.lines().stream()
                .map(l -> new StockReceiptService.LineInput(l.productId(), l.quantity(), l.unitCost()))
                .toList();
        return view(service.record(user, new StockReceiptService.ReceiptInput(
                request.requestKey(), request.branchId(), request.source(),
                request.supplierName(), request.reference(), request.note(), lines,
                request.storageAreaId())));
    }

    @GetMapping("/mine")
    public Page<ReceiptView> mine(@RequestParam(defaultValue = "0") int page,
                                  @RequestParam(defaultValue = "20") int size,
                                  Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        return service.mine(user, page, size).map(StockReceiptController::view);
    }

    @PostMapping("/{id}/reverse")
    public ReceiptView reverse(@PathVariable UUID id, @Valid @RequestBody ReverseRequest request,
                               Authentication authentication) {
        return view(service.reverse((User) authentication.getPrincipal(), id, request.reason()));
    }

    private static ReceiptView view(StockReceipt r) {
        return new ReceiptView(r.getId(), r.getReceiptNumber(), r.getStatus(), r.getSource(),
                r.getSupplierName(), r.getReference(), r.getNote(), r.getBranchId(),
                r.getReceivedBy(), r.getCreatedAt(), r.getReversedAt(), r.getReverseReason(),
                r.getLines().stream()
                        .map(l -> new LineView(l.getProductListingId(), l.getTitle(),
                                l.getQuantity(), l.getUnitCost()))
                        .toList(),
                r.getStorageAreaId());
    }
}
