package com.petcarenexus.integration.maya;

import com.petcarenexus.exception.ApiException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

/** Server-to-server client for the Maya Checkout API. Keys never leave the backend. */
@Component
public class MayaCheckoutClient {

    private static final Logger log = LoggerFactory.getLogger(MayaCheckoutClient.class);
    private static final ParameterizedTypeReference<Map<String, Object>> MAP_TYPE =
            new ParameterizedTypeReference<>() {};
    private static final String CURRENCY = "PHP";

    /** Result of creating a checkout session. */
    public record CreatedCheckout(String checkoutId, String redirectUrl) {}

    /** The fields of a Maya checkout that this app relies on. */
    public record CheckoutStatus(String checkoutId, String status, String paymentStatus,
                                 String requestReferenceNumber, String paymentId) {
        public boolean isPaymentSuccess() {
            return "PAYMENT_SUCCESS".equalsIgnoreCase(paymentStatus);
        }
    }

    private final RestClient restClient;
    private final String mayaBaseUrl;
    private final String mayaPublicKey;
    private final String mayaSecretKey;

    public MayaCheckoutClient(RestClient restClient,
                              @Value("${MAYA_BASE_URL:https://pg-sandbox.paymaya.com}") String mayaBaseUrl,
                              @Value("${MAYA_PUBLIC_KEY:}") String mayaPublicKey,
                              @Value("${MAYA_SECRET_KEY:}") String mayaSecretKey) {
        this.restClient = restClient;
        this.mayaBaseUrl = mayaBaseUrl == null ? "" : mayaBaseUrl.trim().replaceAll("/+$", "");
        this.mayaPublicKey = mayaPublicKey == null ? "" : mayaPublicKey.trim();
        this.mayaSecretKey = mayaSecretKey == null ? "" : mayaSecretKey.trim();
    }

    public CreatedCheckout createCheckoutSession(String requestReferenceNumber, BigDecimal amount,
                                                 String itemName, String firstName, String lastName,
                                                 String email, String successUrl, String failureUrl,
                                                 String cancelUrl) {
        String authorization = basicAuth(mayaPublicKey);

        Map<String, Object> buyer = new LinkedHashMap<>();
        putIfPresent(buyer, "firstName", firstName);
        putIfPresent(buyer, "lastName", lastName);
        if (email != null && !email.isBlank()) {
            buyer.put("contact", Map.of("email", email.trim()));
        }

        Map<String, Object> item = new LinkedHashMap<>();
        item.put("name", itemName);
        item.put("quantity", 1);
        item.put("totalAmount", amount(amount));
        List<Map<String, Object>> items = new ArrayList<>();
        items.add(item);

        Map<String, Object> redirectUrl = new LinkedHashMap<>();
        redirectUrl.put("success", successUrl);
        redirectUrl.put("failure", failureUrl);
        redirectUrl.put("cancel", cancelUrl);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("totalAmount", amount(amount));
        body.put("buyer", buyer);
        body.put("items", items);
        body.put("redirectUrl", redirectUrl);
        body.put("requestReferenceNumber", requestReferenceNumber);

        Map<String, Object> response = call(() -> restClient.post()
                .uri(mayaBaseUrl + "/checkout/v1/checkouts")
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .contentType(MediaType.APPLICATION_JSON)
                .accept(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(MAP_TYPE));

        String checkoutId = text(response, "checkoutId");
        String url = text(response, "redirectUrl");
        if (checkoutId == null || url == null) {
            log.error("Maya checkout response is missing checkoutId or redirectUrl");
            throw gatewayError();
        }
        return new CreatedCheckout(checkoutId, url);
    }

    public CheckoutStatus fetchCheckoutStatus(String checkoutId) {
        if (checkoutId == null || checkoutId.isBlank()) {
            throw gatewayError();
        }
        String authorization = basicAuth(mayaSecretKey);
        String id = checkoutId.trim();

        Map<String, Object> response = call(() -> restClient.get()
                .uri(mayaBaseUrl + "/checkout/v1/checkouts/{id}", id)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .accept(MediaType.APPLICATION_JSON)
                .retrieve()
                .body(MAP_TYPE));

        String paymentId = firstNonBlank(
                text(response, "paymentId"),
                text(response, "transactionReferenceNumber"),
                text(response, "receiptNumber"));
        return new CheckoutStatus(
                firstNonBlank(text(response, "id"), id),
                text(response, "status"),
                text(response, "paymentStatus"),
                text(response, "requestReferenceNumber"),
                paymentId);
    }

    // ---- helpers ----

    private Map<String, Object> call(Supplier<Map<String, Object>> request) {
        try {
            Map<String, Object> response = request.get();
            if (response == null) {
                throw gatewayError();
            }
            return response;
        } catch (RestClientResponseException ex) {
            log.error("Maya API returned HTTP {}: {}", ex.getStatusCode().value(), ex.getResponseBodyAsString());
            throw gatewayError();
        } catch (RestClientException ex) {
            log.error("Maya API request failed: {}", ex.getMessage());
            throw gatewayError();
        }
    }

    private String basicAuth(String key) {
        if (key.isBlank() || mayaBaseUrl.isBlank()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "PAYMENT_NOT_CONFIGURED",
                    "Online payment is not available right now.");
        }
        return "Basic " + Base64.getEncoder().encodeToString((key + ":").getBytes(StandardCharsets.UTF_8));
    }

    private static Map<String, Object> amount(BigDecimal value) {
        Map<String, Object> total = new LinkedHashMap<>();
        total.put("value", value);
        total.put("currency", CURRENCY);
        return total;
    }

    private static void putIfPresent(Map<String, Object> target, String key, String value) {
        if (value != null && !value.isBlank()) {
            target.put(key, value.trim());
        }
    }

    private static String text(Map<String, Object> map, String key) {
        Object value = map.get(key);
        if (value == null) {
            return null;
        }
        String s = String.valueOf(value).trim();
        return s.isEmpty() ? null : s;
    }

    private static String firstNonBlank(String... values) {
        for (String value : values) {
            if (value != null && !value.isBlank()) {
                return value;
            }
        }
        return null;
    }

    private static ApiException gatewayError() {
        return new ApiException(HttpStatus.BAD_GATEWAY, "PAYMENT_GATEWAY_ERROR",
                "We couldn't reach the payment provider. Please try again shortly.");
    }
}
