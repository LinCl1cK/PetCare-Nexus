package com.petcarenexus.repository;

import static com.petcarenexus.repository.FirestoreFutures.await;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Query;
import com.google.cloud.firestore.QuerySnapshot;
import com.google.cloud.firestore.Transaction;
import com.petcarenexus.domain.SlotStatus;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Repository;

/** Persistence for {@code timeSlots/{slotId}}. */
@Repository
public class TimeSlotRepository {

    private static final String COLLECTION = "timeSlots";

    private final Firestore firestore;

    public TimeSlotRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    /** Stored form of a slot, before any stale-hold normalisation. */
    public record TimeSlot(
            String slotId,
            String clinicId,
            String date,
            String startTime,
            String endTime,
            SlotStatus status,
            String heldByBookingId,
            Instant holdExpiresAt) {

        public boolean isHoldExpired(Instant now) {
            return status == SlotStatus.HELD && holdExpiresAt != null && !holdExpiresAt.isAfter(now);
        }

        /** Available outright, or held by a hold that has run out. */
        public boolean isOpen(Instant now) {
            return status == SlotStatus.AVAILABLE || isHoldExpired(now);
        }
    }

    public List<TimeSlot> findByClinicId(String clinicId) {
        return fromQuery(await(clinicQuery(clinicId).get()));
    }

    /** Single-field query, so no composite index is needed. */
    public Query clinicQuery(String clinicId) {
        return collection().whereEqualTo("clinicId", clinicId);
    }

    public DocumentReference documentRef(String slotId) {
        return collection().document(slotId);
    }

    public DocumentReference newDocumentRef() {
        return collection().document();
    }

    public <T> T runInTransaction(Transaction.Function<T> work) {
        return await(firestore.runTransaction(work));
    }

    public static List<TimeSlot> fromQuery(QuerySnapshot snapshot) {
        return snapshot.getDocuments().stream().map(TimeSlotRepository::fromSnapshot).toList();
    }

    public static TimeSlot fromSnapshot(DocumentSnapshot doc) {
        Timestamp expires = doc.getTimestamp("holdExpiresAt");
        return new TimeSlot(
                doc.getId(),
                doc.getString("clinicId"),
                doc.getString("date"),
                doc.getString("startTime"),
                doc.getString("endTime"),
                parseStatus(doc.getString("status")),
                doc.getString("heldByBookingId"),
                expires == null ? null : expires.toDate().toInstant());
    }

    /** An unknown or missing status is treated as booked so a bad document is never offered. */
    private static SlotStatus parseStatus(String value) {
        for (SlotStatus status : SlotStatus.values()) {
            if (status.name().equals(value)) {
                return status;
            }
        }
        return SlotStatus.BOOKED;
    }

    private CollectionReference collection() {
        return firestore.collection(COLLECTION);
    }
}
