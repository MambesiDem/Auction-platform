package com.mambesi.action.seller;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface ActiveSellerStoreRepository extends JpaRepository<ActiveSellerStore, UUID> {}
