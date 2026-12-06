package com.petcarenexus.integration.maps;

import com.petcarenexus.exception.ApiException;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.util.UriComponentsBuilder;

/** Server-side wrapper around Google Maps and OpenStreetMap geocoding APIs. */
@Component
public class GeocodingClient {

    private static final Logger log = LoggerFactory.getLogger(GeocodingClient.class);
    private static final String GEOCODE_URL = "https://maps.googleapis.com/maps/api/geocode/json";
    private static final String NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
    private static final String PHOTON_URL = "https://photon.komoot.io/api/";
    private static final String OSM_USER_AGENT = "PetCareNexus/1.0 (https://petcare-nexus-81cc4.web.app)";
    private static final int RESPONSE_SNIPPET_LENGTH = 200;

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

    @JsonIgnoreProperties(ignoreUnknown = true)
    record PhotonResponse(List<PhotonFeature> features) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record PhotonFeature(PhotonGeometry geometry) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record PhotonGeometry(List<Double> coordinates) {}

    private final RestClient restClient;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final String apiKey;

    public GeocodingClient(RestClient restClient,
                           @Value("${GOOGLE_MAPS_SERVER_API_KEY:}") String apiKey) {
        this.restClient = restClient;
        this.apiKey = apiKey;
    }

    public LatLng geocode(String address) {
        if (address == null || address.isBlank()) throw geocodeFailed();
        String query = normalizeQuery(address);

        if (apiKey != null && !apiKey.isBlank()) {
            LatLng googleResult = geocodeWithGoogle(query);
            if (googleResult != null) {
                logResolved("Google", googleResult);
                return googleResult;
            }
        }

        LatLng nominatimResult = geocodeWithNominatim(query);
        if (nominatimResult != null) {
            logResolved("Nominatim", nominatimResult);
            return nominatimResult;
        }
        LatLng photonResult = geocodeWithPhoton(query);
        if (photonResult != null) {
            logResolved("Photon", photonResult);
            return photonResult;
        }
        throw geocodeFailed();
    }

    private LatLng geocodeWithGoogle(String query) {
        ResponseEntity<String> response = null;
        try {
            response = restClient.get()
                    .uri(GEOCODE_URL + "?address={address}&region=ph&key={key}", query, apiKey)
                    .retrieve()
                    .toEntity(String.class);
            if (!isJson(response) || response.getBody() == null) {
                logParseFailure("Google", response);
                return null;
            }

            GeocodeResponse result = objectMapper.readValue(response.getBody(), GeocodeResponse.class);
            if (result == null
                    || !"OK".equals(result.status())
                    || result.results() == null
                    || result.results().isEmpty()
                    || result.results().get(0).geometry() == null
                    || result.results().get(0).geometry().location() == null) {
                log.info("Google geocoding returned no usable result (status={})",
                        result == null ? "null" : result.status());
                return null;
            }

            Location location = result.results().get(0).geometry().location();
            return new LatLng(location.lat(), location.lng());
        } catch (RestClientResponseException ex) {
            logRequestFailure("Google", ex);
            return null;
        } catch (JsonProcessingException ex) {
            logParseFailure("Google", response);
            return null;
        } catch (RestClientException ex) {
            log.warn("Google geocoding request failed: {}", ex.getClass().getSimpleName());
            return null;
        }
    }

    private LatLng geocodeWithNominatim(String query) {
        ResponseEntity<String> response = null;
        try {
            response = restClient.get()
                    .uri(UriComponentsBuilder.fromUriString(NOMINATIM_URL)
                            .queryParam("format", "jsonv2")
                            .queryParam("limit", 1)
                            .queryParam("countrycodes", "ph")
                            .queryParam("q", query)
                            .build()
                            .encode()
                            .toUri())
                    .header(HttpHeaders.USER_AGENT, OSM_USER_AGENT)
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .toEntity(String.class);
            if (!isJson(response) || response.getBody() == null) {
                logParseFailure("Nominatim", response);
                return null;
            }

            List<NominatimResult> results = objectMapper.readValue(
                    response.getBody(), new TypeReference<>() {});
            if (results == null || results.isEmpty()) return null;

            NominatimResult result = results.get(0);
            if (result == null || result.lat() == null || result.lon() == null) {
                logParseFailure("Nominatim", response);
                return null;
            }
            double lat = Double.parseDouble(result.lat());
            double lng = Double.parseDouble(result.lon());
            if (!Double.isFinite(lat) || !Double.isFinite(lng)) {
                logParseFailure("Nominatim", response);
                return null;
            }
            return new LatLng(lat, lng);
        } catch (RestClientResponseException ex) {
            logRequestFailure("Nominatim", ex);
            return null;
        } catch (JsonProcessingException | NumberFormatException ex) {
            logParseFailure("Nominatim", response);
            return null;
        } catch (RestClientException ex) {
            log.warn("Nominatim geocoding failed: {}", ex.getClass().getSimpleName());
            return null;
        }
    }

    private LatLng geocodeWithPhoton(String query) {
        ResponseEntity<String> response = null;
        try {
            response = restClient.get()
                    .uri(UriComponentsBuilder.fromUriString(PHOTON_URL)
                            .queryParam("q", query)
                            .queryParam("limit", 1)
                            .build()
                            .encode()
                            .toUri())
                    .header(HttpHeaders.USER_AGENT, OSM_USER_AGENT)
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .toEntity(String.class);
            if (!isJson(response) || response.getBody() == null) {
                logParseFailure("Photon", response);
                return null;
            }

            PhotonResponse result = objectMapper.readValue(response.getBody(), PhotonResponse.class);
            if (result == null || result.features() == null || result.features().isEmpty()) return null;
            PhotonFeature feature = result.features().get(0);
            if (feature == null || feature.geometry() == null) {
                logParseFailure("Photon", response);
                return null;
            }
            List<Double> coordinates = feature.geometry().coordinates();
            if (coordinates == null || coordinates.size() < 2
                    || coordinates.get(0) == null || coordinates.get(1) == null) {
                logParseFailure("Photon", response);
                return null;
            }

            double lng = coordinates.get(0);
            double lat = coordinates.get(1);
            if (!Double.isFinite(lat) || !Double.isFinite(lng)) {
                logParseFailure("Photon", response);
                return null;
            }
            return new LatLng(lat, lng);
        } catch (RestClientResponseException ex) {
            logRequestFailure("Photon", ex);
            return null;
        } catch (JsonProcessingException ex) {
            logParseFailure("Photon", response);
            return null;
        } catch (RestClientException ex) {
            log.warn("Photon geocoding failed: {}", ex.getClass().getSimpleName());
            return null;
        }
    }

    private static String normalizeQuery(String address) {
        String query = address.trim();
        return query.toLowerCase(Locale.ROOT).contains("philippines")
                ? query
                : query + ", Philippines";
    }

    private static void logResolved(String provider, LatLng coordinates) {
        log.info("{} geocoding resolved coordinates: ({}, {})",
                provider, coordinates.lat(), coordinates.lng());
    }

    private static void logParseFailure(String provider, ResponseEntity<String> response) {
        log.warn("{} geocoding response could not be parsed (status={}, body={})",
                provider,
                response == null ? "unknown" : response.getStatusCode(),
                bodySnippet(response == null ? null : response.getBody()));
    }

    private static void logRequestFailure(String provider, RestClientResponseException exception) {
        log.warn("{} geocoding request failed (status={}, body={})",
                provider, exception.getStatusCode(), bodySnippet(exception.getResponseBodyAsString()));
    }

    private static String bodySnippet(String body) {
        if (body == null || body.isBlank()) return "<empty>";
        String flattened = body.replaceAll("\\s+", " ").trim();
        if (flattened.length() <= RESPONSE_SNIPPET_LENGTH) return flattened;
        return flattened.substring(0, RESPONSE_SNIPPET_LENGTH) + "...";
    }

    private static boolean isJson(ResponseEntity<?> response) {
        MediaType contentType = response.getHeaders().getContentType();
        return contentType != null && MediaType.APPLICATION_JSON.isCompatibleWith(contentType);
    }

    private static ApiException geocodeFailed() {
        return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "GEOCODE_FAILED",
                "Could not verify clinic address coordinates.");
    }
}
