package com.mambesi.action.barcode;

import com.mambesi.action.user.User;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/barcodes")
public class BarcodeController {

    public record AddRequest(@NotBlank @Size(max = 48) String code) {}

    private final BarcodeService barcodes;

    public BarcodeController(BarcodeService barcodes) {
        this.barcodes = barcodes;
    }

    @GetMapping("/product/{productId}")
    public List<BarcodeService.BarcodeView> list(@PathVariable UUID productId, Authentication authentication) {
        return barcodes.list(user(authentication), productId);
    }

    @PostMapping("/product/{productId}")
    public List<BarcodeService.BarcodeView> add(@PathVariable UUID productId,
                                                @Valid @RequestBody AddRequest request,
                                                Authentication authentication) {
        return barcodes.add(user(authentication), productId, request.code());
    }

    @PostMapping("/product/{productId}/generate")
    public List<BarcodeService.BarcodeView> generate(@PathVariable UUID productId, Authentication authentication) {
        return barcodes.generate(user(authentication), productId);
    }

    @DeleteMapping("/{barcodeId}")
    public List<BarcodeService.BarcodeView> remove(@PathVariable UUID barcodeId, Authentication authentication) {
        return barcodes.remove(user(authentication), barcodeId);
    }

    @GetMapping("/lookup")
    public BarcodeService.ProductHit lookup(@RequestParam String code, Authentication authentication) {
        return barcodes.lookup(user(authentication), code);
    }

    private static User user(Authentication authentication) {
        return (User) authentication.getPrincipal();
    }
}
