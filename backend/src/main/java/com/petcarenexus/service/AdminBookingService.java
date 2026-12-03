package com.petcarenexus.service;

import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.FieldValue;
import com.google.cloud.firestore.Transaction;
import com.petcarenexus.domain.BookingStatus;
import com.petcarenexus.dto.AdminCancelBookingRequest;
import com.petcarenexus.dto.BookingDto;
import com.petcarenexus.exception.ApiException;
import com.petcarenexus.repository.BookingRepository;
import com.petcarenexus.repository.UserRepository;
import com.petcarenexus.repository.UserRepository.UserDocument;
import com.petcarenexus.security.AuthUser;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/** Clinic admin operations queue: list, complete and cancel bookings for the admin's own clinic. */
@Service
public class AdminBookingService {

    private static final Logger log = LoggerFactory.getLogger(AdminBookingService.class);

    private final BookingRepository bookingRepository;
    private final BookingService bookingService;
    private final UserRepository userRepository;

    public AdminBookingService(BookingRepository bookingRepository, BookingService bookingService,
                               UserRepository userRepository) {
        this.bookingRepository = bookingRepository;
        this.bookingService = bookingService;
        this.userRepository = userRepository;
    }

    /**
     * @param date   optional {@code YYYY-MM-DD}; matches {@code slotDate}
     * @param status optional {@link BookingStatus} name
     */
    public List<BookingDto> listBookings(AuthUser admin, String date, String status) {
        String clinicId = requireClinicId(admin);
        LocalDate dateFilter = date == null || date.isBlank() ? null : ManilaTime.parseDate(date.trim());
        String statusFilter = parseStatus(status);

        Map<String, Optional<UserDocument>> owners = new HashMap<>();
        Comparator<BookingDto> ascending = Comparator
                .comparing(BookingDto::slotDate, Comparator.nullsFirst(Comparator.<String>naturalOrder()))
                .thenComparing(BookingDto::slotStartTime, Comparator.nullsFirst(Comparator.<String>naturalOrder()))
                .thenComparing(BookingDto::createdAt, Comparator.nullsFirst(Comparator.<String>naturalOrder()));

        // Single-field Firestore query; every filter and the sort happen here in Java.
        return bookingRepository.findByClinicId(clinicId).stream()
                .filter(booking -> dateFilter == null || dateFilter.toString().equals(booking.slotDate()))
                .filter(booking -> statusFilter == null || statusFilter.equals(booking.status()))
                .sorted(ascending)
                .map(booking -> enrich(booking, owners))
                .toList();
    }

    /** CONFIRMED -> COMPLETED, inside a transaction so a concurrent cancel cannot be overwritten. */
    public BookingDto completeBooking(AuthUser admin, String bookingId) {
        String clinicId = requireClinicId(admin);
        DocumentReference bookingRef = bookingRepository.documentRef(bookingId);

        Transaction.Function<Void> work = tx -> {
            // --- reads ---
            DocumentSnapshot bookingSnap = tx.get(bookingRef).get();

            // --- checks ---
            if (!bookingSnap.exists()) {
                throw bookingNotFound();
            }
            BookingDto booking = BookingRepository.fromSnapshot(bookingSnap);
            requireClinic(clinicId, booking);
            if (!BookingStatus.CONFIRMED.name().equals(booking.status())) {
                throw new ApiException(HttpStatus.CONFLICT, "INVALID_BOOKING_STATE",
                        "Only a confirmed booking can be marked as completed.");
            }

            // --- writes ---
            Map<String, Object> updates = new HashMap<>();
            updates.put("status", BookingStatus.COMPLETED.name());
            updates.put("completedAt", FieldValue.serverTimestamp());
            tx.update(bookingRef, updates);
            return null;
        };
        BookingService.runTransactionUnwrapped(bookingRepository, work);
        return enrich(findExisting(bookingId), new HashMap<>());
    }

    /** HELD/CONFIRMED -> CANCELLED by the clinic; a paid booking becomes REFUNDED and a future slot reopens. */
    public BookingDto cancelBooking(AuthUser admin, String bookingId, AdminCancelBookingRequest request) {
        String clinicId = requireClinicId(admin);
        if (request == null) {
            throw ManilaTime.invalid("A request body with a cancellation reason is required.");
        }
        String reason = BookingService.normaliseCancelReason(request.reason(), true);

        BookingDto cancelled = bookingService.cancelBooking(
                bookingId, BookingService.CANCELLED_BY_ADMIN, reason, booking -> requireClinic(clinicId, booking));
        return enrich(cancelled, new HashMap<>());
    }

    /** Fills ownerName/ownerEmail on legacy Sprint 5-6 bookings from {@code users/{ownerId}}. */
    private BookingDto enrich(BookingDto booking, Map<String, Optional<UserDocument>> cache) {
        boolean missingName = booking.ownerName() == null || booking.ownerName().isBlank();
        boolean missingEmail = booking.ownerEmail() == null || booking.ownerEmail().isBlank();
        if ((!missingName && !missingEmail) || booking.ownerId() == null || booking.ownerId().isBlank()) {
            return booking;
        }
        Optional<UserDocument> owner = cache.computeIfAbsent(booking.ownerId(), this::lookupOwner);
        if (owner.isEmpty()) {
            return booking;
        }
        String name = missingName ? blankToNull(owner.get().fullName()) : booking.ownerName();
        String email = missingEmail ? blankToNull(owner.get().email()) : booking.ownerEmail();
        return booking.withOwner(name, email);
    }

    /** A failed owner lookup must not break the queue; the booking is simply shown un-enriched. */
    private Optional<UserDocument> lookupOwner(String ownerId) {
        try {
            return userRepository.findByUid(ownerId);
        } catch (ApiException ex) {
            log.warn("Could not resolve owner {} for booking enrichment: {}", ownerId, ex.getMessage());
            return Optional.empty();
        }
    }

    private static String parseStatus(String status) {
        if (status == null || status.isBlank()) {
            return null;
        }
        String candidate = status.trim().toUpperCase();
        boolean known = Arrays.stream(BookingStatus.values()).anyMatch(value -> value.name().equals(candidate));
        if (!known) {
            throw ManilaTime.invalid("status must be one of "
                    + String.join(", ", Arrays.stream(BookingStatus.values()).map(Enum::name).toList()) + ".");
        }
        return candidate;
    }

    private static String requireClinicId(AuthUser admin) {
        if (admin == null || admin.clinicId() == null || admin.clinicId().isBlank()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "CLINIC_NOT_FOUND",
                    "No clinic is linked to this account.");
        }
        return admin.clinicId();
    }

    private static void requireClinic(String clinicId, BookingDto booking) {
        if (!clinicId.equals(booking.clinicId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN",
                    "This booking belongs to another clinic.");
        }
    }

    private BookingDto findExisting(String bookingId) {
        return bookingRepository.findById(bookingId).orElseThrow(AdminBookingService::bookingNotFound);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private static ApiException bookingNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "BOOKING_NOT_FOUND", "Booking not found.");
    }
}
