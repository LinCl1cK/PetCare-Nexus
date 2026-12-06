package com.petcarenexus.repository;

import static com.petcarenexus.repository.FirestoreFutures.await;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.FieldValue;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import com.google.cloud.firestore.QuerySnapshot;
import com.google.cloud.firestore.SetOptions;
import com.google.cloud.firestore.Transaction;
import com.petcarenexus.dto.ClinicDto;
import com.petcarenexus.dto.DayHoursDto;
import com.petcarenexus.exception.ApiException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Repository;

/**
 * Persistence for {@code clinics/{clinicId}}. Also owns the transactional link to
 * {@code users/{uid}.clinicId} so clinic creation and user linking commit atomically.
 */
@Repository
public class ClinicRepository {

    private static final String CLINICS = "clinics";
    private static final String CLINIC_INVITES = "clinicInvites";
    private static final String USERS = "users";
    private static final String CODE_FIELD = "externalClinicCode";

    private final Firestore firestore;

    public ClinicRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    public Optional<ClinicDto> findById(String clinicId) {
        DocumentSnapshot snapshot = await(clinics().document(clinicId).get());
        return snapshot.exists() ? Optional.of(toDto(snapshot)) : Optional.empty();
    }

    /**
     * Single-field {@code whereIn} lookup on {@code geohash4} (no composite index). Callers must
     * filter {@code isActive} in Java. Firestore allows at most 30 values per {@code whereIn}.
     */
    public List<ClinicDto> findByGeohash4In(List<String> geohashCells) {
        if (geohashCells == null || geohashCells.isEmpty()) {
            return List.of();
        }
        QuerySnapshot snapshot = await(clinics().whereIn("geohash4", geohashCells).get());
        List<ClinicDto> result = new ArrayList<>();
        for (QueryDocumentSnapshot doc : snapshot.getDocuments()) {
            result.add(toDto(doc));
        }
        return result;
    }

    public void validateAdminInvite(String normalizedCode) {
        DocumentSnapshot inviteSnap = await(firestore.collection(CLINIC_INVITES)
                .document(normalizedCode)
                .get());
        if (!inviteSnap.exists()
                || !normalizedCode.equals(inviteSnap.getString("code"))
                || !Boolean.FALSE.equals(inviteSnap.getBoolean("used"))) {
            if (inviteSnap.exists() && Boolean.TRUE.equals(inviteSnap.getBoolean("used"))) {
                throw new ApiException(HttpStatus.CONFLICT, "INVITE_ALREADY_USED",
                        "This clinic invite code has already been used.");
            }
            throw new ApiException(HttpStatus.NOT_FOUND, "INVALID_INVITE_CODE",
                    "This clinic invite code is invalid.");
        }
    }

    public void claimAdminInvite(String uid, String normalizedCode) {
        DocumentReference inviteRef = firestore.collection(CLINIC_INVITES).document(normalizedCode);
        DocumentReference userRef = firestore.collection(USERS).document(uid);

        Transaction.Function<Void> work = tx -> {
            // Read all documents before writing, as required by Firestore transactions.
            DocumentSnapshot inviteSnap = tx.get(inviteRef).get();
            DocumentSnapshot userSnap = tx.get(userRef).get();

            if (!inviteSnap.exists()
                    || !normalizedCode.equals(inviteSnap.getString("code"))) {
                throw new ApiException(HttpStatus.NOT_FOUND, "INVALID_INVITE_CODE",
                        "This clinic invite code is invalid.");
            }
            if (Boolean.TRUE.equals(inviteSnap.getBoolean("used"))) {
                throw new ApiException(HttpStatus.CONFLICT, "INVITE_ALREADY_USED",
                        "This clinic invite code has already been used.");
            }
            if (!userSnap.exists()) {
                throw new ApiException(HttpStatus.CONFLICT, "PROFILE_NOT_BOOTSTRAPPED",
                        "Your user profile is not ready yet. Please try again.");
            }
            if ("CLINIC_ADMIN".equals(userSnap.getString("role"))) {
                throw new ApiException(HttpStatus.CONFLICT, "ALREADY_CLINIC_ADMIN",
                        "This account is already a clinic administrator.");
            }

            Map<String, Object> inviteUpdates = new HashMap<>();
            inviteUpdates.put("used", true);
            inviteUpdates.put("usedByUid", uid);
            inviteUpdates.put("usedAt", FieldValue.serverTimestamp());
            tx.update(inviteRef, inviteUpdates);

            Map<String, Object> userUpdates = new HashMap<>();
            userUpdates.put("role", "CLINIC_ADMIN");
            userUpdates.put("clinicId", null);
            tx.set(userRef, userUpdates, SetOptions.merge());
            return null;
        };
        await(firestore.runTransaction(work));
    }

    /**
     * Creates the clinic and links it to the admin user in one transaction. All reads happen
     * before any write.
     *
     * @return the new clinic id
     */
    public String createForAdmin(String uid, Map<String, Object> data, String externalClinicCode) {
        DocumentReference clinicRef = clinics().document();
        DocumentReference userRef = firestore.collection(USERS).document(uid);

        Transaction.Function<String> work = tx -> {
            // --- reads ---
            DocumentSnapshot userSnap = tx.get(userRef).get();
            QuerySnapshot codeSnap = externalClinicCode == null
                    ? null
                    : tx.get(clinics().whereEqualTo(CODE_FIELD, externalClinicCode).limit(1)).get();

            // --- checks ---
            if (userSnap.exists() && userSnap.getString("clinicId") != null) {
                throw new ApiException(HttpStatus.CONFLICT, "CLINIC_ALREADY_EXISTS",
                        "This account already has a clinic profile.");
            }
            if (codeSnap != null && !codeSnap.isEmpty()) {
                throw codeInUse();
            }

            // --- writes ---
            Map<String, Object> doc = new HashMap<>(data);
            doc.put("createdAt", FieldValue.serverTimestamp());
            doc.put("updatedAt", FieldValue.serverTimestamp());
            tx.create(clinicRef, doc);
            tx.set(userRef, Map.of("clinicId", clinicRef.getId()), SetOptions.merge());
            return clinicRef.getId();
        };
        return await(firestore.runTransaction(work));
    }

    /**
     * Applies partial updates after verifying the clinic exists, belongs to {@code adminUid} and
     * that {@code newExternalCode} (when non-null) is not used by another clinic.
     */
    public void updateForAdmin(String clinicId, String adminUid, Map<String, Object> updates,
                               String newExternalCode) {
        DocumentReference ref = clinics().document(clinicId);

        Transaction.Function<Void> work = tx -> {
            // --- reads ---
            DocumentSnapshot snap = tx.get(ref).get();
            QuerySnapshot dupes = newExternalCode == null
                    ? null
                    : tx.get(clinics().whereEqualTo(CODE_FIELD, newExternalCode).limit(2)).get();

            // --- checks ---
            if (!snap.exists() || !adminUid.equals(snap.getString("adminUid"))) {
                throw new ApiException(HttpStatus.NOT_FOUND, "CLINIC_NOT_FOUND", "Clinic not found.");
            }
            if (dupes != null) {
                for (QueryDocumentSnapshot other : dupes) {
                    if (!other.getId().equals(clinicId)) {
                        throw codeInUse();
                    }
                }
            }

            // --- writes ---
            Map<String, Object> doc = new HashMap<>(updates);
            doc.put("updatedAt", FieldValue.serverTimestamp());
            tx.update(ref, doc);
            return null;
        };
        await(firestore.runTransaction(work));
    }

    /** Reference for transactional reads owned by a caller. */
    public DocumentReference documentRef(String clinicId) {
        return clinics().document(clinicId);
    }

    /** Maps a snapshot read inside a caller's transaction. */
    public static ClinicDto fromSnapshot(DocumentSnapshot snapshot) {
        return toDto(snapshot);
    }

    private CollectionReference clinics() {
        return firestore.collection(CLINICS);
    }

    private static ApiException codeInUse() {
        return new ApiException(HttpStatus.CONFLICT, "CODE_IN_USE",
                "This external clinic code is already in use.");
    }

    @SuppressWarnings("unchecked")
    private static ClinicDto toDto(DocumentSnapshot doc) {
        Map<String, DayHoursDto> hours = new LinkedHashMap<>();
        Object rawHours = doc.get("openingHours");
        if (rawHours instanceof Map<?, ?> map) {
            map.forEach((key, value) -> {
                if (key instanceof String day && value instanceof Map<?, ?> dayMap) {
                    hours.put(day, new DayHoursDto(
                            (String) dayMap.get("open"),
                            (String) dayMap.get("close"),
                            Boolean.TRUE.equals(dayMap.get("closed"))));
                }
            });
        }

        List<String> specialties = new ArrayList<>();
        Object rawSpecialties = doc.get("specialties");
        if (rawSpecialties instanceof List<?> list) {
            list.forEach(item -> specialties.add(String.valueOf(item)));
        }

        Double lat = doc.getDouble("lat");
        Double lng = doc.getDouble("lng");
        Double fee = doc.getDouble("consultationFee");
        Boolean active = doc.getBoolean("isActive");

        return new ClinicDto(
                doc.getId(),
                doc.getString("adminUid"),
                doc.getString("name"),
                doc.getString("address"),
                lat == null ? 0d : lat,
                lng == null ? 0d : lng,
                doc.getString("geohash"),
                doc.getString("geohash4"),
                hours,
                fee == null ? 0d : fee,
                specialties,
                doc.getString(CODE_FIELD),
                active == null || active,
                toInstant(doc.getTimestamp("createdAt")),
                toInstant(doc.getTimestamp("updatedAt")));
    }

    private static Instant toInstant(Timestamp timestamp) {
        return timestamp == null ? null : timestamp.toDate().toInstant();
    }
}
