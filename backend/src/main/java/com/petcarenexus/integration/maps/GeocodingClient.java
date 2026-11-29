package com.petcarenexus.integration.maps;

import com.petcarenexus.exception.ApiException;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/** Server-side wrapper around the Google Maps Geocoding API. The API key never leaves the backend. */
@Component
public class GeocodingClient {

    private static final Logger log = LoggerFactory.getLogger(GeocodingClient.class);
    private static final String GEOCODE_URL = "https://maps.googleapis.com/maps/api/geocode/json";
    private static final String NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";

    public record LatLng(double lat, double lng) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record GeocodeResponse(String status, List<Result> results) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Result(Geometry geometry) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Geometry(Location location) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Location(double lat, double lng) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record NominatimResult(String lat, String lon) {}

    private final RestClient restClient;
    private final String apiKey;

    public GeocodingClient(RestClient restClient,
                           @Value("${GOOGLE_MAPS_SERVER_API_KEY:}") String apiKey) {
        this.restClient = restClient;
        this.apiKey = apiKey;
    }

    public LatLng geocode(String address) {
        if (address == null || address.isBlank()) throw geocodeFailed();

        if (apiKey != null && !apiKey.isBlank()) {
            LatLng googleResult = geocodeWithGoogle(address);
            if (googleResult != null) return googleResult;
        }

        LatLng nominatimResult = geocodeWithNominatim(address);
        if (nominatimResult != null) return nominatimResult;
        throw geocodeFailed();
    }

    private LatLng geocodeWithGoogle(String address) {
        try {
            GeocodeResponse response = restClient.get()
                    .uri(GEOCODE_URL + "?address={address}&region=ph&key={key}", address, apiKey)
                    .retrieve()
                    .body(GeocodeResponse.class);
            if (response == null
                    || !"OK".equals(response.status())
                    || response.results() == null
                    || response.results().isEmpty()
                    || response.results().get(0).geometry() == null
                    || response.results().get(0).geometry().location() == null) {
                log.info("Google geocoding returned no usable result (status={})",
                        response == null ? "null" : response.status());
                return null;
            }

            Location location = response.results().get(0).geometry().location();
            return new LatLng(location.lat(), location.lng());
        } catch (RestClientException ex) {
            // Do not log the exception message: it can contain the request URL (and therefore the API key).
            log.warn("Geocoding request failed: {}", ex.getClass().getSimpleName());
            return null;
        }
    }

    private LatLng geocodeWithNominatim(String address) {
        try {
            List<NominatimResult> results = restClient.get()
                    .uri(NOMINATIM_URL + "?format=json&limit=1&q={address}", address)
                    .header(HttpHeaders.USER_AGENT, "PetCareNexus/1.0")
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});
            if (results == null || results.isEmpty()) return null;

            NominatimResult result = results.get(0);
            if (result == null || result.lat() == null || result.lon() == null) return null;
            double lat = Double.parseDouble(result.lat());
            double lng = Double.parseDouble(result.lon());
            if (!Double.isFinite(lat) || !Double.isFinite(lng)) return null;
            return new LatLng(lat, lng);
        } catch (RestClientException | NumberFormatException ex) {
            log.warn("Nominatim geocoding failed: {}", ex.getClass().getSimpleName());
            return null;
        }
    }

    private static ApiException geocodeFailed() {
        return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "GEOCODE_FAILED",
                "Could not verify clinic address coordinates.");
    }
}
