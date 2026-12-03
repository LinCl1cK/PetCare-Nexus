package com.petcarenexus.repository;

import static com.petcarenexus.repository.FirestoreFutures.await;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.FieldValue;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QuerySnapshot;
import com.petcarenexus.dto.PetDto;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Repository;

@Repository
public class PetRepository {

    private static final String COLLECTION = "pets";

    private final Firestore firestore;

    public PetRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    public List<PetDto> findByOwnerId(String ownerId) {
        QuerySnapshot snapshot =
                await(firestore.collection(COLLECTION).whereEqualTo("ownerId", ownerId).get());
        return snapshot.getDocuments().stream()
                .map(PetRepository::toDto)
                .sorted(Comparator.comparing(PetDto::createdAt, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
    }

    public Optional<PetDto> findById(String petId) {
        DocumentSnapshot snapshot = await(firestore.collection(COLLECTION).document(petId).get());
        return snapshot.exists() ? Optional.of(toDto(snapshot)) : Optional.empty();
    }

    public PetDto create(Map<String, Object> data) {
        DocumentReference ref = firestore.collection(COLLECTION).document();
        Map<String, Object> doc = new HashMap<>(data);
        doc.put("createdAt", FieldValue.serverTimestamp());
        doc.put("updatedAt", FieldValue.serverTimestamp());
        await(ref.set(doc));
        return toDto(await(ref.get()));
    }

    public PetDto update(String petId, Map<String, Object> updates) {
        DocumentReference ref = firestore.collection(COLLECTION).document(petId);
        Map<String, Object> doc = new HashMap<>(updates);
        doc.put("updatedAt", FieldValue.serverTimestamp());
        await(ref.update(doc));
        return toDto(await(ref.get()));
    }

    public void delete(String petId) {
        await(firestore.collection(COLLECTION).document(petId).delete());
    }

    /** Reference for transactional reads owned by a caller. */
    public DocumentReference documentRef(String petId) {
        return firestore.collection(COLLECTION).document(petId);
    }

    /** Maps a snapshot read inside a caller's transaction. */
    public static PetDto fromSnapshot(DocumentSnapshot snapshot) {
        return toDto(snapshot);
    }

    private static PetDto toDto(DocumentSnapshot doc) {
        Double weight = doc.getDouble("weightKg");
        return new PetDto(
                doc.getId(),
                doc.getString("ownerId"),
                doc.getString("name"),
                doc.getString("species"),
                doc.getString("breed"),
                doc.getString("birthDate"),
                weight == null ? 0d : weight,
                doc.getString("healthNotes"),
                doc.getString("petvaxShareCode"),
                toInstant(doc.getTimestamp("createdAt")),
                toInstant(doc.getTimestamp("updatedAt")));
    }

    private static Instant toInstant(Timestamp timestamp) {
        return timestamp == null ? null : timestamp.toDate().toInstant();
    }
}
