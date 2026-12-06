package com.petcarenexus.integration.maps;

import com.petcarenexus.exception.ApiException;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriComponentsBuilder;

/** Server-side wrapper around Google Geocoding API v4 with ArcGIS fallback. */
@Component
public class GeocodingClient {

    private static final Logger log = LoggerFactory.getLogger(GeocodingClient.class);
    private static final String GOOGLE_V4_URL =
            "https://geocode.googleapis.com/v4/geocode/address/{address}";
    private static final String ARCGIS_URL =
            "https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates";

    public record LatLng(double lat, double lng) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record GoogleV4Response(List<GoogleV4Result> results) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record GoogleV4Result(GoogleV4Location location) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record GoogleV4Location(Double latitude, Double longitude) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ArcGisResponse(List<ArcGisCandidate> candidates) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ArcGisCandidate(ArcGisLocation location) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ArcGisLocation(Double x, Double y) {}

    private final RestClient restClient;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final String apiKey;

    public GeocodingClient(RestClient restClient,
                           @Value("${GOOGLE_MAPS_SERVER_API_KEY:}") String apiKey) {
        this.restClient = restClient;
        this.apiKey = apiKey;
    }

    public LatLng geocode(String address) {
        String rawTrimmedQuery = address == null ? "" : address.trim();
        if (rawTrimmedQuery.isBlank()) {
            log.warn("Geocoding failed: address is blank");
            throw geocodeFailed();
        }

        String normalizedQuery = normalizeQuery(rawTrimmedQuery);
        if (apiKey != null && !apiKey.isBlank()) {
            LatLng googleResult = geocodeWithGoogleV4(normalizedQuery);
            if (googleResult != null) {
                logResolved("Google-v4", googleResult);
                return googleResult;
            }
        }

        LatLng arcGisResult = geocodeWithArcGis(rawTrimmedQuery);
        if (arcGisResult != null) {
            logResolved("ArcGIS", arcGisResult);
            return arcGisResult;
        }
        log.warn("Geocoding failed: no provider returned coordinates");
        throw geocodeFailed();
    }

    private LatLng geocodeWithGoogleV4(String normalizedQuery) {
        try {
            String body = restClient.get()
                    .uri(UriComponentsBuilder.fromUriString(GOOGLE_V4_URL)
                            .buildAndExpand(normalizedQuery)
                            .encode()
                            .toUri())
                    .header("X-Goog-Api-Key", apiKey)
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .body(String.class);
            if (body == null || body.isBlank()) return null;

            GoogleV4Response response = objectMapper.readValue(body, GoogleV4Response.class);
            if (response == null || response.results() == null || response.results().isEmpty()) return null;
            GoogleV4Result result = response.results().get(0);
            if (result == null || result.location() == null) return null;

            GoogleV4Location location = result.location();
            return validCoordinates(location.latitude(), location.longitude());
        } catch (RestClientException | JsonProcessingException ex) {
            return null;
        }
    }

    private LatLng geocodeWithArcGis(String rawTrimmedQuery) {
        try {
            String body = restClient.get()
                    .uri(UriComponentsBuilder.fromUriString(ARCGIS_URL)
                            .queryParam("SingleLine", rawTrimmedQuery)
                            .queryParam("countryCode", "PHL")
                            .queryParam("maxLocations", 1)
                            .queryParam("forStorage", false)
                            .queryParam("f", "json")
                            .build()
                            .encode()
                            .toUri())
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .body(String.class);
            if (body == null || body.isBlank()) return null;

            ArcGisResponse response = objectMapper.readValue(body, ArcGisResponse.class);
            if (response == null || response.candidates() == null || response.candidates().isEmpty()) return null;
            ArcGisCandidate candidate = response.candidates().get(0);
            if (candidate == null || candidate.location() == null) return null;
            return validCoordinates(candidate.location().y(), candidate.location().x());
        } catch (RestClientException | JsonProcessingException ex) {
            return null;
        }
    }

    private static String normalizeQuery(String query) {
        return query.toLowerCase(Locale.ROOT).contains("philippines")
                ? query
                : query + ", Philippines";
    }

    private static LatLng validCoordinates(Double lat, Double lng) {
        if (lat == null || lng == null
                || !Double.isFinite(lat) || !Double.isFinite(lng)
                || lat < -90.0 || lat > 90.0
                || lng < -180.0 || lng > 180.0) {
            return null;
        }
        return new LatLng(lat, lng);
    }

    private static void logResolved(String provider, LatLng coordinates) {
        log.info("{} geocoding resolved coordinates: ({}, {})",
                provider, coordinates.lat(), coordinates.lng());
    }

    private static ApiException geocodeFailed() {
        return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "GEOCODE_FAILED",
                "Could not verify clinic address coordinates.");
    }
}
