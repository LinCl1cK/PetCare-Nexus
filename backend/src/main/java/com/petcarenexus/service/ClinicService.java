package com.petcarenexus.service;

import ch.hsr.geohash.GeoHash;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseAuthException;
import com.petcarenexus.dto.ClaimAdminRequest;
import com.petcarenexus.dto.ClaimAdminResponse;
import com.petcarenexus.dto.ClinicDto;
import com.petcarenexus.dto.CreateClinicRequest;
import com.petcarenexus.dto.DayHoursDto;
import com.petcarenexus.dto.UpdateClinicRequest;
import com.petcarenexus.exception.ApiException;
import com.petcarenexus.integration.maps.GeocodingClient;
import com.petcarenexus.integration.maps.GeocodingClient.LatLng;
import com.petcarenexus.repository.ClinicRepository;
import com.petcarenexus.security.AuthUser;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class ClinicService {

    private static final Logger log = LoggerFactory.getLogger(ClinicService.class);
    private static final List<String> DAYS =
            List.of("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday");
    private static final Pattern TIME = Pattern.compile("^([01]\\d|2[0-3]):[0-5]\\d$");
    private static final Pattern CODE = Pattern.compile("^[A-Za-z0-9-]{2,32}$");
    private static final int MAX_SPECIALTIES = 5;
    private static final Set<String> SPECIALTY_FILLER_WORDS = Set.of(
            "pet", "pets", "care", "clinic", "vet", "veterinary", "medicine", "service", "services");
    private static final Map<String, String> CANONICAL_SPECIALTIES = canonicalSpecialties();

    private final ClinicRepository clinicRepository;
    private final GeocodingClient geocodingClient;
    private final FirebaseAuth firebaseAuth;

    public ClinicService(ClinicRepository clinicRepository,
                         GeocodingClient geocodingClient,
                         FirebaseAuth firebaseAuth) {
        this.clinicRepository = clinicRepository;
        this.geocodingClient = geocodingClient;
        this.firebaseAuth = firebaseAuth;
    }

    public ClinicDto getClinic(AuthUser user) {
        return loadOwnedClinic(user);
    }

    public void validateAdminInvite(String inviteCode) {
        clinicRepository.validateAdminInvite(normalizeInviteCode(inviteCode));
    }

    public ClaimAdminResponse claimAdminInvite(AuthUser user, ClaimAdminRequest request) {
        String normalizedCode = normalizeInviteCode(request.inviteCode());
        clinicRepository.claimAdminInvite(user.uid(), normalizedCode);

        try {
            firebaseAuth.setCustomUserClaims(user.uid(), Map.of("role", "CLINIC_ADMIN"));
        } catch (FirebaseAuthException ex) {
            log.error("Clinic admin invite was redeemed but claims could not be set for {}", user.uid(), ex);
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "CLAIM_SYNC_FAILED",
                    "Invite redeemed, but administrator access could not be refreshed. Please retry.");
        }

        return new ClaimAdminResponse("CLINIC_ADMIN", null);
    }

    public LatLng previewGeocode(String address) {
        return geocodingClient.geocode(address);
    }

    private static String normalizeInviteCode(String inviteCode) {
        return inviteCode == null ? "" : inviteCode.trim().toUpperCase(Locale.ROOT);
    }

    public ClinicDto createClinic(AuthUser user, CreateClinicRequest request) {
        Map<String, Object> hours = normalizeHours(request.openingHours(), true);
        validateFee(request.consultationFee());
        List<String> specialties = normalizeSpecialties(request.specialties());

        // Geocode BEFORE touching Firestore so a failure aborts the save.
        LatLng coordinates = geocodingClient.geocode(request.address());

        Map<String, Object> data = new HashMap<>();
        data.put("adminUid", user.uid());
        data.put("name", request.name());
        data.put("openingHours", hours);
        data.put("consultationFee", request.consultationFee());
        data.put("specialties", specialties);
        data.put("externalClinicCode", request.externalClinicCode());
        data.put("isActive", true);
        putLocation(data, request.address(), coordinates);

        String clinicId = clinicRepository.createForAdmin(user.uid(), data, request.externalClinicCode());

        try {
            firebaseAuth.setCustomUserClaims(user.uid(), Map.of("role", "CLINIC_ADMIN", "clinicId", clinicId));
        } catch (FirebaseAuthException ex) {
            // The clinic is already committed and users/{uid}.clinicId is set. The frontend's
            // refreshClaims() re-syncs custom claims via /api/me/bootstrap, so this is recoverable.
            log.error("Clinic {} created but custom claims could not be set for {}", clinicId, user.uid(), ex);
        }

        return clinicRepository.findById(clinicId)
                .orElseThrow(() -> new IllegalStateException("Clinic missing after creation: " + clinicId));
    }

    public ClinicDto updateClinic(AuthUser user, UpdateClinicRequest request) {
        ClinicDto current = loadOwnedClinic(user);
        String clinicId = current.clinicId();

        Map<String, Object> updates = new HashMap<>();
        if (request.name() != null) updates.put("name", request.name());
        if (request.consultationFee() != null) {
            validateFee(request.consultationFee());
            updates.put("consultationFee", request.consultationFee());
        }
        if (request.specialties() != null) updates.put("specialties", normalizeSpecialties(request.specialties()));
        if (request.isActive() != null) updates.put("isActive", request.isActive());

        if (request.openingHours() != null) {
            normalizeHours(request.openingHours(), false)
                    .forEach((day, value) -> updates.put("openingHours." + day, value));
        }

        String codeToCheck = null;
        if (request.externalClinicCode() != null) {
            String code = request.externalClinicCode();
            if (code.isEmpty()) {
                updates.put("externalClinicCode", null);
            } else {
                if (!CODE.matcher(code).matches()) {
                    throw validation("externalClinicCode must be 2-32 letters, digits or hyphens.");
                }
                updates.put("externalClinicCode", code);
                codeToCheck = code;
            }
        }

        // Re-geocode only when the address actually changed (before the transaction).
        if (request.address() != null && !request.address().equals(current.address())) {
            LatLng coordinates = geocodingClient.geocode(request.address());
            putLocation(updates, request.address(), coordinates);
        }

        clinicRepository.updateForAdmin(clinicId, user.uid(), updates, codeToCheck);

        return clinicRepository.findById(clinicId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "CLINIC_NOT_FOUND", "Clinic not found."));
    }

    // ---------------------------------------------------------------- helpers

    private ClinicDto loadOwnedClinic(AuthUser user) {
        String clinicId = user.clinicId();
        if (clinicId == null || clinicId.isBlank()) {
            throw clinicNotFound();
        }
        return clinicRepository.findById(clinicId)
                .filter(clinic -> user.uid().equals(clinic.adminUid()))
                .orElseThrow(ClinicService::clinicNotFound);
    }

    private static void putLocation(Map<String, Object> target, String address, LatLng coordinates) {
        String geohash = GeoHash.geoHashStringWithCharacterPrecision(coordinates.lat(), coordinates.lng(), 9);
        target.put("address", address);
        target.put("lat", coordinates.lat());
        target.put("lng", coordinates.lng());
        target.put("geohash", geohash);
        target.put("geohash4", geohash.substring(0, 4));
    }

    private static List<String> normalizeSpecialties(List<String> specialties) {
        if (specialties == null) return List.of();
        if (specialties.size() > MAX_SPECIALTIES) {
            throw validation("You can select up to " + MAX_SPECIALTIES + " specialties.");
        }

        List<String> normalized = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (String value : specialties) {
            if (value == null || value.isBlank()) {
                throw validation("Specialties cannot contain blank values.");
            }

            String display = formatSpecialty(value);
            String key = specialtyKey(display);
            String canonical = CANONICAL_SPECIALTIES.get(key);
            if (canonical == null) {
                canonical = CANONICAL_SPECIALTIES.get(withoutFillerWords(key));
            }
            if (canonical != null) display = canonical;

            String deduplicationKey = specialtySimilarityKey(display);
            if (deduplicationKey.isBlank()) {
                throw validation("Enter a specialty name other than filler words.");
            }
            if (seen.add(deduplicationKey)) normalized.add(display);
        }
        return List.copyOf(normalized);
    }

    private static Map<String, String> canonicalSpecialties() {
        Map<String, String> aliases = new HashMap<>();
        addSpecialtyAliases(aliases, "Emergency Care",
                "emergency", "er", "urgent care", "critical care", "24/7 emergency", "trauma");
        addSpecialtyAliases(aliases, "General Practice",
                "general", "gp", "checkup", "check-up", "wellness", "primary care", "consultation");
        addSpecialtyAliases(aliases, "Dermatology", "skin", "skin care", "allergy", "allergies", "coat", "fur", "itch");
        addSpecialtyAliases(aliases, "Dentistry", "dental", "teeth", "oral", "oral care", "tooth");
        addSpecialtyAliases(aliases, "Vaccination & Preventive Care",
                "vaccine", "vaccines", "vaccination", "vaccinations", "deworming", "immunization",
                "preventive", "shots");
        addSpecialtyAliases(aliases, "Surgery", "surgical", "spay", "neuter", "spay and neuter", "operation");
        addSpecialtyAliases(aliases, "Internal Medicine", "internal", "gastro", "gastroenterology", "chronic care");
        addSpecialtyAliases(aliases, "Orthopedics",
                "orthopedic", "bone", "bones", "joint", "joints", "fracture", "lameness");
        addSpecialtyAliases(aliases, "Ophthalmology", "eye", "eyes", "vision", "ocular");
        addSpecialtyAliases(aliases, "Cardiology", "heart", "cardiac");
        addSpecialtyAliases(aliases, "Exotic Pets",
                "exotic", "exotics", "avian", "bird", "birds", "rabbit", "reptile", "pocket pets");
        addSpecialtyAliases(aliases, "Diagnostics & Imaging",
                "diagnostic", "diagnostics", "xray", "x-ray", "ultrasound", "lab", "laboratory", "blood test");
        return Map.copyOf(aliases);
    }

    private static void addSpecialtyAliases(Map<String, String> aliases, String canonical, String... values) {
        aliases.put(specialtyKey(canonical), canonical);
        for (String value : values) aliases.put(specialtyKey(value), canonical);
    }

    private static String formatSpecialty(String value) {
        String cleaned = value.trim().replaceAll("[.,!?;:]+", " ").replaceAll("\\s+", " ").trim();
        String[] words = cleaned.split(" ");
        for (int i = 0; i < words.length; i++) {
            String[] parts = words[i].split("(?<=[-'])|(?=[-'])");
            StringBuilder titleCase = new StringBuilder();
            for (String part : parts) {
                if (part.equals("-") || part.equals("'")) {
                    titleCase.append(part);
                } else if (!part.isEmpty()) {
                    titleCase.append(part.substring(0, 1).toUpperCase(Locale.ROOT))
                            .append(part.substring(1).toLowerCase(Locale.ROOT));
                }
            }
            words[i] = titleCase.toString();
        }
        return String.join(" ", words);
    }

    private static String specialtyKey(String value) {
        return value.toLowerCase(Locale.ROOT)
                .replace("&", " and ")
                .replaceAll("[^\\p{L}\\p{N}]+", " ")
                .replaceAll("\\s+", " ")
                .trim();
    }

    private static String withoutFillerWords(String key) {
        return List.of(key.split(" "))
                .stream()
                .filter(word -> !SPECIALTY_FILLER_WORDS.contains(word))
                .reduce((left, right) -> left + " " + right)
                .orElse("");
    }

    private static String specialtySimilarityKey(String specialty) {
        TreeSet<String> roots = new TreeSet<>();
        for (String token : specialtyKey(specialty).split(" ")) {
            if (token.isBlank() || SPECIALTY_FILLER_WORDS.contains(token)) continue;
            roots.add(singularize(token));
        }
        return String.join(" ", roots);
    }

    private static String singularize(String word) {
        if (word.equals("species") || word.equals("series")) return word;
        if (word.length() > 4 && word.endsWith("ies")) return word.substring(0, word.length() - 3) + "y";
        if (word.length() > 4 && word.endsWith("es")) return word.substring(0, word.length() - 2);
        if (word.length() > 3 && word.endsWith("s") && !word.endsWith("ss")) {
            return word.substring(0, word.length() - 1);
        }
        return word;
    }

    private static void validateFee(Double fee) {
        if (fee == null || fee < 0 || fee.isNaN() || fee.isInfinite()) {
            throw validation("consultationFee must be zero or greater.");
        }
    }

    /**
     * Validates opening hours and converts them to Firestore maps. Closed days are stored with
     * null open/close.
     */
    private static Map<String, Object> normalizeHours(Map<String, DayHoursDto> hours, boolean requireAllDays) {
        if (hours == null || hours.isEmpty()) {
            throw validation("openingHours is required.");
        }
        Map<String, Object> result = new LinkedHashMap<>();
        for (Map.Entry<String, DayHoursDto> entry : hours.entrySet()) {
            String day = entry.getKey();
            DayHoursDto value = entry.getValue();
            if (!DAYS.contains(day)) {
                throw validation("openingHours contains an unknown day: " + day + ".");
            }
            if (value == null) {
                throw validation("openingHours." + day + " is required.");
            }
            Map<String, Object> normalized = new LinkedHashMap<>();
            if (value.closed()) {
                normalized.put("open", null);
                normalized.put("close", null);
                normalized.put("closed", true);
            } else {
                if (value.open() == null || value.close() == null
                        || !TIME.matcher(value.open()).matches() || !TIME.matcher(value.close()).matches()) {
                    throw validation("openingHours." + day + " needs open and close times in HH:mm.");
                }
                if (value.open().compareTo(value.close()) >= 0) {
                    throw validation("openingHours." + day + " must open before it closes.");
                }
                normalized.put("open", value.open());
                normalized.put("close", value.close());
                normalized.put("closed", false);
            }
            result.put(day, normalized);
        }
        if (requireAllDays) {
            for (String day : DAYS) {
                if (!result.containsKey(day)) {
                    throw validation("openingHours." + day + " is required.");
                }
            }
        }
        return result;
    }

    private static ApiException validation(String message) {
        return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_ERROR", message);
    }

    private static ApiException clinicNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "CLINIC_NOT_FOUND", "Clinic not found.");
    }
}
