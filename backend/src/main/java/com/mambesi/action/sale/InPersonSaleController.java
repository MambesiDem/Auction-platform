package com.mambesi.action.sale;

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
@RequestMapping("/api/in-person-sales")
public class InPersonSaleController {

    public record LineRequest(
            @NotNull UUID productId,
            @NotNull @Min(1) @Max(10000) Integer quantity,
            // Leave out to use the product's own price.
            @DecimalMin("0") @DecimalMax("1000000") BigDecimal unitPrice
    ) {}

    public record SaleRequest(
            @NotBlank @Size(max = 64) String requestKey,
            UUID branchId,
            @NotNull InPersonSale.Payment paymentMethod,
            @Size(max = 120) String customerName,
            @Size(max = 30) String customerPhone,
            @NotEmpty @Size(max = 50) List<@Valid LineRequest> lines
    ) {}

    public record VoidRequest(@NotBlank @Size(max = 500) String reason) {}

    public record LineView(UUID productId, String title, BigDecimal unitPrice,
                           int quantity, BigDecimal lineTotal) {}

    public record SaleView(UUID id, String receiptNumber, InPersonSale.Status status,
                           InPersonSale.Payment paymentMethod, BigDecimal total, UUID branchId,
                           String customerName, String customerPhone, String recordedBy,
                           LocalDateTime createdAt, LocalDateTime voidedAt, String voidReason,
                           List<LineView> lines) {}

    private final InPersonSaleService service;

    public InPersonSaleController(InPersonSaleService service) {
        this.service = service;
    }

    @PostMapping
    public SaleView record(@Valid @RequestBody SaleRequest request, Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        List<InPersonSaleService.LineInput> lines = request.lines().stream()
                .map(l -> new InPersonSaleService.LineInput(l.productId(), l.quantity(), l.unitPrice()))
                .toList();
        return view(service.record(user, new InPersonSaleService.SaleInput(
                request.requestKey(), request.branchId(), request.paymentMethod(),
                request.customerName(), request.customerPhone(), lines)));
    }

    @GetMapping("/mine")
    public Page<SaleView> mine(@RequestParam(defaultValue = "0") int page,
                               @RequestParam(defaultValue = "20") int size,
                               Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        return service.mine(user, page, size).map(InPersonSaleController::view);
    }

    @GetMapping("/{id}")
    public SaleView get(@PathVariable UUID id, Authentication authentication) {
        return view(service.get((User) authentication.getPrincipal(), id));
    }

    @PostMapping("/{id}/void")
    public SaleView voidSale(@PathVariable UUID id, @Valid @RequestBody VoidRequest request,
                             Authentication authentication) {
        return view(service.voidSale((User) authentication.getPrincipal(), id, request.reason()));
    }

    private static SaleView view(InPersonSale s) {
        return new SaleView(s.getId(), s.getReceiptNumber(), s.getStatus(), s.getPaymentMethod(),
                s.getTotal(), s.getBranchId(), s.getCustomerName(), s.getCustomerPhone(),
                s.getRecordedBy(), s.getCreatedAt(), s.getVoidedAt(), s.getVoidReason(),
                s.getLines().stream()
                        .map(l -> new LineView(l.getProductListingId(), l.getTitle(),
                                l.getUnitPrice(), l.getQuantity(), l.getLineTotal()))
                        .toList());
    }
}
