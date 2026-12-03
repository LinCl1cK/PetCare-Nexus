package com.petcarenexus.repository;

import static com.petcarenexus.repository.FirestoreFutures.await;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QuerySnapshot;
import com.google.cloud.firestore.Transaction;
import com.petcarenexus.dto.BookingDto;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Repository;

/** Persistence for {@code bookings/{bookingId}}. */
@Repository
public class BookingRepository {

    private static final String COLLECTION = "bookings";

    private final Firestore firestore;

    public BookingRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    public Optional<BookingDto> findById(String bookingId) {
        DocumentSnapshot snapshot = await(documentRef(bookingId).get());
        return snapshot.exists() ? Optional.of(fromSnapshot(snapshot)) : Optional.empty();
    }

    /** Single-field query; expiry is evaluated by the caller in Java. */
    public List<BookingDto> findByStatus(String status) {
        QuerySnapshot snapshot = await(collection().whereEqualTo("status", status).get());
        return snapshot.getDocuments().stream().map(BookingRepository::fromSnapshot).toList();
    }

    public DocumentReference documentRef(String bookingId) {
        return collection().document(bookingId);
    }

    public DocumentReference newDocumentRef() {
        return collection().document();
    }

    public <T> T runInTransaction(Transaction.Function<T> work) {
        return await(firestore.runTransaction(work));
    }

    public static BookingDto fromSnapshot(DocumentSnapshot doc) {
        Double fee = doc.getDouble("consultationFee");
        return new BookingDto(
                doc.getId(),
                doc.getString("ownerId"),
                doc.getString("clinicId"),
                doc.getString("clinicName"),
                doc.getString("petId"),
                doc.getString("petName"),
                doc.getString("petvaxShareCode"),
                doc.getString("slotId"),
                doc.getString("slotDate"),
                doc.getString("slotStartTime"),
                doc.getString("slotEndTime"),
                doc.getString("reason"),
                doc.getString("triageSessionId"),
                fee == null ? 0d : fee,
                doc.getString("status"),
                doc.getString("paymentStatus"),
                toIso(doc.getTimestamp("holdExpiresAt")),
                toIso(doc.getTimestamp("createdAt")));
    }

    private static String toIso(Timestamp timestamp) {
        Instant instant = timestamp == null ? null : timestamp.toDate().toInstant();
        return instant == null ? null : instant.toString();
    }

    private CollectionReference collection() {
        return firestore.collection(COLLECTION);
    }
}
