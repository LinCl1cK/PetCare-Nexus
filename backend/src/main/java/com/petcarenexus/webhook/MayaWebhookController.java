package com.petcarenexus.webhook;

import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.petcarenexus.service.PaymentConfirmationService;

/**
 * Maya payment webhook. Public ({@code permitAll}) on purpose: the payload is only a pointer, and
 * {@link PaymentConfirmationService} re-reads the real payment state from Maya before changing anything.
 */
@RestController
@RequestMapping("/api/webhooks/maya")
public class MayaWebhookController {

    private final PaymentConfirmationService paymentConfirmationService;

    public MayaWebhookController(PaymentConfirmationService paymentConfirmationService) {
        this.paymentConfirmationService = paymentConfirmationService;
    }

    @PostMapping
    public ResponseEntity<Void> receive(@RequestBody Map<String, Object> payload) {
        String checkoutId = firstText(payload, "checkoutId", "id");
        String bookingId = firstText(payload, "requestReferenceNumber");
        paymentConfirmationService.confirmFromMayaCheckout(bookingId, checkoutId);
        return ResponseEntity.ok().build();
    }

    private static String firstText(Map<String, Object> payload, String... keys) {
        if (payload == null) {
            return null;
        }
        for (String key : keys) {
            Object value = payload.get(key);
            if (value != null && !String.valueOf(value).isBlank()) {
                return String.valueOf(value).trim();
            }
        }
        return null;
    }
}
