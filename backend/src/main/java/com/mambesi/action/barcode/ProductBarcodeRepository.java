package com.mambesi.action.barcode;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProductBarcodeRepository extends JpaRepository<ProductBarcode, UUID> {

    List<ProductBarcode> findByProductListingIdOrderByCreatedAtAsc(UUID productListingId);

    boolean existsBySellerProfileIdAndCode(UUID sellerProfileId, String code);

    Optional<ProductBarcode> findBySellerProfileIdInAndCode(Collection<UUID> sellerProfileIds, String code);
}
