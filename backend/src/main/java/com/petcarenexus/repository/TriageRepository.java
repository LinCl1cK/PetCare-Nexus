package com.petcarenexus.repository;

import static com.petcarenexus.repository.FirestoreFutures.await;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.FieldValue;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import com.google.cloud.firestore.QuerySnapshot;
import com.petcarenexus.dto.TriageResponse;
import com.petcarenexus.integration.triage.TriageAssessment;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Repository;

@Repository
public class TriageRepository {

    private static final String COLLECTION = "triageSessions";

    private final Firestore firestore;

    public TriageRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    public TriageResponse create(
            String ownerId,
            String petId,
            String petName,
            String species,
            String symptoms,
            String duration,
            TriageAssessment assessment) {
        DocumentReference ref = firestore.collection(COLLECTION).document();
        Map<String, Object> doc = new HashMap<>();
        doc.put("ownerId", ownerId);
        doc.put("petId", petId);
        doc.put("petName", petName);
        doc.put("species", species);
        doc.put("symptoms", symptoms);
        doc.put("duration", duration);
        doc.put("urgency", assessment.urgency());
        doc.put("summary", assessment.summary());
        doc.put("possibleCauses", assessment.possibleCauses());
        doc.put("immediateActions", assessment.immediateActions());
        doc.put("redFlags", assessment.redFlags());
        doc.put("recommendedSpecialty", assessment.recommendedSpecialty());
        doc.put("disclaimer", assessment.disclaimer());
        doc.put("createdAt", FieldValue.serverTimestamp());
        await(ref.set(doc));
        return toResponse(await(ref.get()));
    }

    /**
     * Newest sessions first. Deliberately queries by {@code ownerId} only and sorts in Java so no
     * composite Firestore index is required.
     */
    public List<TriageResponse> findByOwnerId(String ownerId, int limit) {
        QuerySnapshot snapshot =
                await(firestore.collection(COLLECTION).whereEqualTo("ownerId", ownerId).get());
        Comparator<QueryDocumentSnapshot> byCreatedAt = Comparator.comparing(
                (QueryDocumentSnapshot d) -> d.getTimestamp("createdAt"),
                Comparator.nullsFirst(Comparator.<Timestamp>naturalOrder()));
        return snapshot.getDocuments().stream()
                .sorted(byCreatedAt.reversed())
                .limit(limit)
                .map(TriageRepository::toResponse)
                .toList();
    }

    private static TriageResponse toResponse(DocumentSnapshot doc) {
        Timestamp createdAt = doc.getTimestamp("createdAt");
        return new TriageResponse(
                doc.getId(),
                doc.getString("petId"),
                doc.getString("petName"),
                doc.getString("species"),
                doc.getString("symptoms"),
                doc.getString("duration"),
                doc.getString("urgency"),
                doc.getString("summary"),
                stringList(doc, "possibleCauses"),
                stringList(doc, "immediateActions"),
                stringList(doc, "redFlags"),
                doc.getString("recommendedSpecialty"),
                doc.getString("disclaimer"),
                createdAt == null ? null : createdAt.toDate().toInstant().toString());
    }

    private static List<String> stringList(DocumentSnapshot doc, String field) {
        Object raw = doc.get(field);
        if (raw instanceof List<?> list) {
            return list.stream().filter(String.class::isInstance).map(String.class::cast).toList();
        }
        return List.of();
    }
}
