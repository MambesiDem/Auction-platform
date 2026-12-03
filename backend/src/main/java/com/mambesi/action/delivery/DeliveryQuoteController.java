package com.mambesi.action.delivery;

import com.mambesi.action.user.User;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.UUID;

/** What the buyer sees: the delivery price, and nothing about how it is shared. */
@RestController
@RequestMapping("/api/orders/{orderId}/delivery-quote")
public class DeliveryQuoteController {

    public record View(boolean available, String message, BigDecimal price) {}

    private final DeliveryQuoteService quotes;

    public DeliveryQuoteController(DeliveryQuoteService quotes) {
        this.quotes = quotes;
    }

    @GetMapping
    public View get(@PathVariable UUID orderId, Authentication authentication) {
        DeliveryQuoteService.Quote quote =
                quotes.quoteForBuyer((User) authentication.getPrincipal(), orderId);

        return new View(quote.available(), quote.message(), quote.price());
    }
}