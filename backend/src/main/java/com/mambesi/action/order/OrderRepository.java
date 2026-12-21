package com.mambesi.action.order;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Collection;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OrderRepository extends JpaRepository<Order, UUID> {

    @EntityGraph(attributePaths = {
            "buyer", "auctionItem", "auctionItem.owner"
    })
    Optional<Order> findFirstByAuctionItemIdOrderByCreatedAtDescIdDesc(
            UUID auctionId
    );

    @EntityGraph(attributePaths = {
            "buyer", "seller", "auctionItem", "auctionItem.owner"
    })
    List<Order> findBySellerProfileIdInOrderByCreatedAtDesc(Collection<UUID> profileIds);

    default Optional<Order> findByAuctionItemId(UUID id) {
        return findFirstByAuctionItemIdOrderByCreatedAtDescIdDesc(id);
    }

    @EntityGraph(attributePaths = {
            "buyer", "auctionItem", "auctionItem.owner"
    })
    List<Order> findByBuyerIdOrderByCreatedAtDesc(UUID id);

    boolean existsByBuyerIdAndProductListingIdAndStatus(
            UUID buyerId, UUID listingId, OrderStatus status);

    @Query("select o.id from Order o "
            + "where o.status = :status "
            + "and o.auctionItem is null "
            + "and o.productListing is not null "
            + "and o.paymentDeadline <= :now "
            + "order by o.paymentDeadline")
    List<UUID> findExpiredBuyNowOrderIds(
            @Param("status") OrderStatus status,
            @Param("now") LocalDateTime now);

    default List<Order> findByBuyerId(UUID id) {
        return findByBuyerIdOrderByCreatedAtDesc(id);
    }

    // Use the seller saved on the order, supporting both sale formats.
    @EntityGraph(attributePaths = {
            "buyer", "seller", "auctionItem", "auctionItem.owner"
    })
    List<Order> findBySellerEmailOrderByCreatedAtDesc(String email);

    // Preserve existing callers while using the saved seller.
    default List<Order> findByAuctionItemOwnerEmail(String email) {
        return findBySellerEmailOrderByCreatedAtDesc(email);
    }

    default List<Order> findByAuctionItemOwnerEmailOrderByCreatedAtDesc(
            String email
    ) {
        return findBySellerEmailOrderByCreatedAtDesc(email);
    }

    @EntityGraph(attributePaths = {
            "buyer", "auctionItem", "auctionItem.owner"
    })
    List<Order> findByAuctionItemIdIn(Collection<UUID> ids);

    List<Order> findByStatus(OrderStatus status);

    @Query("""
            select o.auctionItem.id
            from Order o
            where o.status = :status
              and o.auctionItem is not null
              and o.paymentDeadline <= :now
              and not exists (
                  select p.id
                  from Payment p
                  where p.order = o
                    and p.status <> com.mambesi.action.payment.PaymentStatus.FAILED
              )
            """)
    List<UUID> findExpiredAuctionIds(
            @Param("status") OrderStatus status,
            @Param("now") LocalDateTime now
    );

    /** True when the buyer already has an order in this status that holds the listing on a line. */
    @org.springframework.data.jpa.repository.Query("select count(l) > 0 from OrderLine l "
            + "where l.order.buyer.id = :buyerId and l.productListing.id = :listingId "
            + "and l.order.status = :status")
    boolean existsLineForBuyer(@org.springframework.data.repository.query.Param("buyerId") UUID buyerId,
                               @org.springframework.data.repository.query.Param("listingId") UUID listingId,
                               @org.springframework.data.repository.query.Param("status") OrderStatus status);
}
