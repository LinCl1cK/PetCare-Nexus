package com.petcarenexus.service;

import ch.hsr.geohash.GeoHash;
import com.petcarenexus.dto.ClinicDto;
import com.petcarenexus.dto.ClinicSearchItemDto;
import com.petcarenexus.dto.DayHoursDto;
import com.petcarenexus.dto.PublicGeocodeResponse;
import com.petcarenexus.exception.ApiException;
import com.petcarenexus.integration.maps.GeocodingClient;
import com.petcarenexus.repository.ClinicRepository;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/** Public clinic discovery: 9-cell geohash lookup, Haversine filtering, open-now and text filters. */
@Service
public class ClinicSearchService {

    private static final double EARTH_RADIUS_KM = 6371.0;
    private static final double MAX_RADIUS_KM = 50.0;
    private static final int GEOHASH_PRECISION = 4;
    private static final ZoneId MANILA = ZoneId.of("Asia/Manila");
    private static final int MIN_ADDRESS_LENGTH = 2;
    private static final int MAX_ADDRESS_LENGTH = 250;

    private final ClinicRepository clinicRepository;
    private final GeocodingClient geocodingClient;

    public ClinicSearchService(ClinicRepository clinicRepository, GeocodingClient geocodingClient) {
        this.clinicRepository = clinicRepository;
        this.geocodingClient = geocodingClient;
    }

    public List<ClinicSearchItemDto> search(double lat, double lng, double radiusKm, String q, boolean openNow) {
        validate(lat, lng, radiusKm);

        List<String> cells = nineCells(lat, lng);
        ZonedDateTime now = ZonedDateTime.now(MANILA);
        String needle = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);

        record Hit(ClinicDto clinic, double distance, boolean open) {}
        List<Hit> hits = new ArrayList<>();

        for (ClinicDto clinic : clinicRepository.findByGeohash4In(cells)) {
            if (!Boolean.TRUE.equals(clinic.isActive())) {
                continue;
            }
            double distance = haversineKm(lat, lng, clinic.lat(), clinic.lng());
            if (distance > radiusKm) {
                continue;
            }
            if (!needle.isEmpty() && !matches(clinic, needle)) {
                continue;
            }
            boolean open = isOpenNow(clinic.openingHours(), now);
            if (openNow && !open) {
                continue;
            }
            hits.add(new Hit(clinic, distance, open));
        }

        hits.sort(Comparator.comparingDouble(Hit::distance));

        List<ClinicSearchItemDto> result = new ArrayList<>(hits.size());
        for (Hit hit : hits) {
            ClinicDto c = hit.clinic();
            result.add(new ClinicSearchItemDto(
                    c.clinicId(),
                    c.name(),
                    c.address(),
                    c.lat(),
                    c.lng(),
                    Math.round(hit.distance() * 10.0) / 10.0,
                    c.openingHours(),
                    hit.open(),
                    c.consultationFee(),
                    c.specialties(),
                    c.externalClinicCode()));
        }
        return result;
    }

    public PublicGeocodeResponse geocode(String address) {
        String trimmed = address == null ? "" : address.trim();
        if (trimmed.length() < MIN_ADDRESS_LENGTH || trimmed.length() > MAX_ADDRESS_LENGTH) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_ERROR",
                    "Address must be between " + MIN_ADDRESS_LENGTH + " and " + MAX_ADDRESS_LENGTH + " characters.");
        }
        GeocodingClient.LatLng coords = geocodingClient.geocode(trimmed);
        return new PublicGeocodeResponse(trimmed, coords.lat(), coords.lng());
    }

    private static void validate(double lat, double lng, double radiusKm) {
        boolean latOk = Double.isFinite(lat) && lat >= -90.0 && lat <= 90.0;
        boolean lngOk = Double.isFinite(lng) && lng >= -180.0 && lng <= 180.0;
        boolean radiusOk = Double.isFinite(radiusKm) && radiusKm > 0.0 && radiusKm <= MAX_RADIUS_KM;
        if (!latOk || !lngOk) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_COORDS",
                    "lat must be within -90..90 and lng within -180..180.");
        }
        if (!radiusOk) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_COORDS",
                    "radiusKm must be greater than 0 and at most 50.");
        }
    }

    private static List<String> nineCells(double lat, double lng) {
        GeoHash center = GeoHash.withCharacterPrecision(lat, lng, GEOHASH_PRECISION);
        Set<String> cells = new LinkedHashSet<>();
        cells.add(center.toBase32());
        for (GeoHash neighbor : center.getAdjacent()) {
            if (neighbor != null) {
                cells.add(neighbor.toBase32());
            }
        }
        return new ArrayList<>(cells);
    }

    static double haversineKm(double lat1, double lng1, double lat2, double lng2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
    }

    static boolean isOpenNow(Map<String, DayHoursDto> hours, ZonedDateTime now) {
        if (hours == null) {
            return false;
        }
        DayHoursDto today = hours.get(now.getDayOfWeek().name().toLowerCase(Locale.ROOT));
        if (today == null || today.closed() || today.open() == null || today.close() == null) {
            return false;
        }
        try {
            LocalTime open = LocalTime.parse(today.open());
            LocalTime close = LocalTime.parse(today.close());
            LocalTime time = now.toLocalTime();
            if (close.isBefore(open)) {
                return !time.isBefore(open) || time.isBefore(close);
            }
            return !time.isBefore(open) && time.isBefore(close);
        } catch (DateTimeParseException ex) {
            return false;
        }
    }

    private static boolean matches(ClinicDto clinic, String needle) {
        if (contains(clinic.name(), needle) || contains(clinic.address(), needle)) {
            return true;
        }
        if (clinic.specialties() != null) {
            for (String specialty : clinic.specialties()) {
                if (contains(specialty, needle)) {
                    return true;
                }
            }
        }
        return false;
    }

    private static boolean contains(String value, String needle) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(needle);
    }
}
