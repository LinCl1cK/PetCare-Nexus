package com.petcarenexus.service;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.FieldValue;
import com.google.cloud.firestore.Transaction;
import com.petcarenexus.domain.BookingStatus;
import com.petcarenexus.domain.PaymentStatus;
import com.petcarenexus.domain.SlotStatus;
import com.petcarenexus.dto.BookingDto;
import com.petcarenexus.dto.CheckoutSessionResponse;
import com.petcarenexus.dto.ClinicDto;
import com.petcarenexus.dto.HoldBookingRequest;
import com.petcarenexus.dto.PetDto;
import com.petcarenexus.exception.ApiException;
import com.petcarenexus.repository.BookingRepository;
import com.petcarenexus.repository.ClinicRepository;
import com.petcarenexus.repository.PetRepository;
import com.petcarenexus.repository.TimeSlotRepository;
import com.petcarenexus.repository.TimeSlotRepository.TimeSlot;
import com.petcarenexus.repository.UserRepository;
import com.petcarenexus.repository.UserRepository.UserDocument;
import com.petcarenexus.integration.maya.MayaCheckoutClient;
import com.petcarenexus.integration.maya.MayaCheckoutClient.CreatedCheckout;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class BookingService {

    static final Duration HOLD_DURATION = Duration.ofMinutes(15);
    private static final int MIN_REASON = 3;
    private static final int MAX_REASON = 300;
    private static final double MIN_CHECKOUT_FEE = 1.00d;

    private final BookingRepository bookingRepository;
    private final TimeSlotRepository timeSlotRepository;
    private final PetRepository petRepository;
    private final ClinicRepository clinicRepository;
    private final UserRepository userRepository;
    private final MayaCheckoutClient mayaCheckoutClient;
    private final PaymentConfirmationService paymentConfirmationService;
    private final String frontendBaseUrl;

    public BookingService(BookingRepository bookingRepository, TimeSlotRepository timeSlotRepository,
                          PetRepository petRepository, ClinicRepository clinicRepository,
                          UserRepository userRepository, MayaCheckoutClient mayaCheckoutClient,
                          PaymentConfirmationService paymentConfirmationService,
                          @Value("${FRONTEND_BASE_URL:http://localhost:5173}") String frontendBaseUrl) {
        this.bookingRepository = bookingRepository;
        this.timeSlotRepository = timeSlotRepository;
        this.petRepository = petRepository;
        this.clinicRepository = clinicRepository;
        this.userRepository = userRepository;
        this.mayaCheckoutClient = mayaCheckoutClient;
        this.paymentConfirmationService = paymentConfirmationService;
        this.frontendBaseUrl = frontendBaseUrl == null ? "" : frontendBaseUrl.trim().replaceAll("/+$", "");
    }

    public BookingDto holdSlot(String ownerUid, HoldBookingRequest request) {
        if (request == null) {
            throw ManilaTime.invalid("A request body is required.");
        }
        String clinicId = requireId(request.clinicId(), "clinicId");
        String slotId = requireId(request.slotId(), "slotId");
        String petId = requireId(request.petId(), "petId");
        String reason = request.reason() == null ? "" : request.reason().trim();
        if (reason.length() < MIN_REASON || reason.length() > MAX_REASON) {
            throw ManilaTime.invalid("reason must be between " + MIN_REASON + " and " + MAX_REASON
                    + " characters.");
        }
        String triageSessionId = request.triageSessionId() == null || request.triageSessionId().isBlank()
                ? null
                : requireId(request.triageSessionId().trim(), "triageSessionId");

        DocumentReference petRef = petRepository.documentRef(petId);
        DocumentReference clinicRef = clinicRepository.documentRef(clinicId);
        DocumentReference slotRef = timeSlotRepository.documentRef(slotId);
        DocumentReference bookingRef = bookingRepository.newDocumentRef();

        Transaction.Function<Void> work = tx -> {
            // --- reads ---
            DocumentSnapshot petSnap = tx.get(petRef).get();
            DocumentSnapshot clinicSnap = tx.get(clinicRef).get();
            DocumentSnapshot slotSnap = tx.get(slotRef).get();

            // --- checks ---
            if (!petSnap.exists()) {
                throw new ApiException(HttpStatus.NOT_FOUND, "PET_NOT_FOUND", "Pet not found.");
            }
            PetDto pet = PetRepository.fromSnapshot(petSnap);
            if (!ownerUid.equals(pet.ownerId())) {
                throw new ApiException(HttpStatus.FORBIDDEN, "NOT_YOUR_PET",
                        "This pet belongs to another account.");
            }
            ClinicDto clinic = clinicSnap.exists() ? ClinicRepository.fromSnapshot(clinicSnap) : null;
            if (clinic == null || !clinic.isActive()) {
                throw new ApiException(HttpStatus.NOT_FOUND, "CLINIC_NOT_FOUND", "Clinic not found.");
            }
            TimeSlot slot = slotSnap.exists() ? TimeSlotRepository.fromSnapshot(slotSnap) : null;
            if (slot == null || !clinicId.equals(slot.clinicId())) {
                throw new ApiException(HttpStatus.NOT_FOUND, "SLOT_NOT_FOUND", "Time slot not found.");
            }
            // Evaluated inside the function so a retried transaction uses a fresh clock reading.
            Instant now = Instant.now();
            boolean future = ManilaTime.isFuture(
                    LocalDate.parse(slot.date()), LocalTime.parse(slot.startTime()), now);
            if (!future || !slot.isOpen(now)) {
                throw new ApiException(HttpStatus.CONFLICT, "SLOT_UNAVAILABLE",
                        "This time slot is no longer available.");
            }

            // --- writes ---
            Instant expiresAt = now.plus(HOLD_DURATION).truncatedTo(ChronoUnit.MILLIS);
            Timestamp holdExpiresAt = Timestamp.of(Date.from(expiresAt));

            Map<String, Object> slotUpdates = new HashMap<>();
            slotUpdates.put("status", SlotStatus.HELD.name());
            slotUpdates.put("heldByBookingId", bookingRef.getId());
            slotUpdates.put("holdExpiresAt", holdExpiresAt);
            tx.update(slotRef, slotUpdates);

            Map<String, Object> booking = new HashMap<>();
            booking.put("ownerId", ownerUid);
            booking.put("clinicId", clinicId);
            booking.put("clinicName", clinic.name());
            booking.put("petId", petId);
            booking.put("petName", pet.name());
            booking.put("petvaxShareCode", pet.petvaxShareCode());
            booking.put("slotId", slotId);
            booking.put("slotDate", slot.date());
            booking.put("slotStartTime", slot.startTime());
            booking.put("slotEndTime", slot.endTime());
            booking.put("reason", reason);
            booking.put("triageSessionId", triageSessionId);
            booking.put("consultationFee", clinic.consultationFee());
            booking.put("status", BookingStatus.HELD.name());
            booking.put("paymentStatus", PaymentStatus.UNPAID.name());
            booking.put("holdExpiresAt", holdExpiresAt);
            booking.put("createdAt", FieldValue.serverTimestamp());
            tx.create(bookingRef, booking);
            return null;
        };
        bookingRepository.runInTransaction(work);

        // Re-read so the response carries the committed server timestamp.
        return findExisting(bookingRef.getId());
    }

    public BookingDto getBooking(String ownerUid, String bookingId) {
        BookingDto booking = findExisting(bookingId);
        requireOwner(ownerUid, booking);
        return booking;
    }

    public BookingDto releaseHold(String ownerUid, String bookingId) {
        DocumentReference bookingRef = bookingRepository.documentRef(bookingId);

        Transaction.Function<Void> work = tx -> {
            // --- reads ---
            DocumentSnapshot bookingSnap = tx.get(bookingRef).get();
            if (!bookingSnap.exists()) {
                throw bookingNotFound();
            }
            BookingDto booking = BookingRepository.fromSnapshot(bookingSnap);
            requireOwner(ownerUid, booking);
            if (!BookingStatus.HELD.name().equals(booking.status())) {
                throw new ApiException(HttpStatus.CONFLICT, "BOOKING_NOT_HELD",
                        "Only an active hold can be released.");
            }
            DocumentReference slotRef = timeSlotRepository.documentRef(booking.slotId());
            DocumentSnapshot slotSnap = tx.get(slotRef).get();

            // --- writes ---
            tx.update(bookingRef, Map.of("status", BookingStatus.CANCELLED.name()));
            releaseSlotIfHeldBy(tx, slotRef, slotSnap, bookingId);
            return null;
        };
        bookingRepository.runInTransaction(work);
        return findExisting(bookingId);
    }

    /**
     * Starts a Maya checkout for an active hold. A lapsed hold is expired here, atomically, so the
     * slot goes back on sale before the owner is told the hold is gone.
     */
    public CheckoutSessionResponse createCheckoutSession(String ownerUid, String bookingId) {
        BookingDto booking = findExisting(bookingId);
        requireOwner(ownerUid, booking);
        if (!BookingStatus.HELD.name().equals(booking.status())) {
            throw new ApiException(HttpStatus.CONFLICT, "BOOKING_NOT_HELD",
                    "Only an active hold can be paid for.");
        }
        if (booking.holdExpiresAt() == null || isDue(booking, Instant.now())) {
            expireHold(bookingId);
            throw new ApiException(HttpStatus.CONFLICT, "HOLD_EXPIRED",
                    "Your 15-minute hold has expired. No payment has been taken.");
        }
        if (booking.consultationFee() < MIN_CHECKOUT_FEE) {
            throw ManilaTime.invalid("The consultation fee must be at least 1.00 PHP for online payment.");
        }

        UserDocument user = userRepository.findByUid(ownerUid).orElseThrow(() ->
                new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Account not found."));
        String firstName = user.firstName() == null || user.firstName().isBlank()
                ? user.fullName()
                : user.firstName();

        String base = frontendBaseUrl + "/bookings/" + bookingId + "/return";
        BigDecimal amount = BigDecimal.valueOf(booking.consultationFee()).setScale(2, RoundingMode.HALF_UP);
        CreatedCheckout checkout = mayaCheckoutClient.createCheckoutSession(
                bookingId,
                amount,
                "Consultation - " + booking.clinicName(),
                firstName,
                user.lastName(),
                user.email(),
                base,
                base + "?status=failed",
                frontendBaseUrl + "/book/" + booking.clinicId() + "?bookingId=" + bookingId);

        bookingRepository.saveMayaCheckoutId(bookingId, checkout.checkoutId());
        return new CheckoutSessionResponse(checkout.checkoutId(), checkout.redirectUrl());
    }

    /** Owner-triggered poll: asks Maya directly and confirms the booking when payment succeeded. */
    public BookingDto verifyPayment(String ownerUid, String bookingId) {
        BookingDto booking = findExisting(bookingId);
        requireOwner(ownerUid, booking);
        if (BookingStatus.CONFIRMED.name().equals(booking.status())
                && PaymentStatus.PAID.name().equals(booking.paymentStatus())) {
            return booking;
        }
        if (booking.mayaCheckoutId() == null || booking.mayaCheckoutId().isBlank()) {
            throw new ApiException(HttpStatus.CONFLICT, "CHECKOUT_NOT_STARTED",
                    "Checkout has not been started for this booking.");
        }
        paymentConfirmationService.confirmFromMayaCheckout(bookingId, booking.mayaCheckoutId());
        return findExisting(bookingId);
    }

    /** Held bookings whose deadline has passed, as of {@code now}. */
    List<String> findExpiredHoldIds(Instant now) {
        return bookingRepository.findByStatus(BookingStatus.HELD.name()).stream()
                .filter(booking -> isDue(booking, now))
                .map(BookingDto::bookingId)
                .toList();
    }

    /**
     * Atomically expires one hold. The state is re-checked inside the transaction because the
     * booking may have been released or confirmed since it was listed.
     *
     * @return true when this call expired the booking
     */
    boolean expireHold(String bookingId) {
        DocumentReference bookingRef = bookingRepository.documentRef(bookingId);

        Transaction.Function<Boolean> work = tx -> {
            // --- reads ---
            DocumentSnapshot bookingSnap = tx.get(bookingRef).get();
            if (!bookingSnap.exists()) {
                return false;
            }
            BookingDto booking = BookingRepository.fromSnapshot(bookingSnap);
            if (!BookingStatus.HELD.name().equals(booking.status()) || !isDue(booking, Instant.now())) {
                return false;
            }
            DocumentReference slotRef = timeSlotRepository.documentRef(booking.slotId());
            DocumentSnapshot slotSnap = tx.get(slotRef).get();

            // --- writes ---
            tx.update(bookingRef, Map.of("status", BookingStatus.EXPIRED.name()));
            releaseSlotIfHeldBy(tx, slotRef, slotSnap, bookingId);
            return true;
        };
        return bookingRepository.runInTransaction(work);
    }

    private static void releaseSlotIfHeldBy(Transaction tx, DocumentReference slotRef,
                                            DocumentSnapshot slotSnap, String bookingId) {
        if (!slotSnap.exists()) {
            return;
        }
        TimeSlot slot = TimeSlotRepository.fromSnapshot(slotSnap);
        if (slot.status() != SlotStatus.HELD || !bookingId.equals(slot.heldByBookingId())) {
            return;
        }
        Map<String, Object> updates = new HashMap<>();
        updates.put("status", SlotStatus.AVAILABLE.name());
        updates.put("heldByBookingId", null);
        updates.put("holdExpiresAt", null);
        tx.update(slotRef, updates);
    }

    private static boolean isDue(BookingDto booking, Instant now) {
        return booking.holdExpiresAt() != null && !Instant.parse(booking.holdExpiresAt()).isAfter(now);
    }

    private BookingDto findExisting(String bookingId) {
        return bookingRepository.findById(bookingId).orElseThrow(BookingService::bookingNotFound);
    }

    private static void requireOwner(String ownerUid, BookingDto booking) {
        if (!ownerUid.equals(booking.ownerId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "NOT_YOUR_BOOKING",
                    "This booking belongs to another account.");
        }
    }

    /** Rejects blank ids and slashes, which Firestore would read as a nested path. */
    private static String requireId(String value, String field) {
        if (value == null || value.isBlank() || value.contains("/")) {
            throw ManilaTime.invalid(field + " is required and must be a valid id.");
        }
        return value;
    }

    private static ApiException bookingNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "BOOKING_NOT_FOUND", "Booking not found.");
    }
}
