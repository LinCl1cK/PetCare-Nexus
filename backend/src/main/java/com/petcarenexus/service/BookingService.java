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
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Consumer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class BookingService {

    static final Duration HOLD_DURATION = Duration.ofMinutes(15);
    static final String CANCELLED_BY_OWNER = "OWNER";
    static final String CANCELLED_BY_ADMIN = "CLINIC_ADMIN";

    private static final int MIN_REASON = 3;
    private static final int MAX_REASON = 300;
    private static final int MAX_CANCEL_REASON = 300;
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

    /** Kept for callers that only have the uid; the owner email then comes from {@code users/{uid}}. */
    public BookingDto holdSlot(String ownerUid, HoldBookingRequest request) {
        return holdSlot(ownerUid, null, request);
    }

    /**
     * @param authEmail the authenticated user's email ({@code AuthUser.email()}); used for the
     *                  {@code ownerEmail} snapshot when the user document has none. May be null.
     */
    public BookingDto holdSlot(String ownerUid, String authEmail, HoldBookingRequest request) {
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

        // Snapshot the owner's identity onto the booking so the clinic queue never needs a join.
        OwnerSnapshot owner = resolveOwner(ownerUid, authEmail);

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
            booking.put("ownerName", owner.name());
            booking.put("ownerEmail", owner.email());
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
            booking.put("cancelledBy", null);
            booking.put("cancellationReason", null);
            booking.put("cancelledAt", null);
            booking.put("completedAt", null);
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

    /**
     * Every booking owned by {@code ownerUid}, newest slot first. Single-field Firestore query;
     * the ordering is done here so no composite index is required.
     */
    public List<BookingDto> getOwnerBookings(String ownerUid) {
        Comparator<BookingDto> ascending = Comparator
                .comparing(BookingDto::slotDate, Comparator.nullsFirst(Comparator.<String>naturalOrder()))
                .thenComparing(BookingDto::slotStartTime, Comparator.nullsFirst(Comparator.<String>naturalOrder()))
                .thenComparing(BookingDto::createdAt, Comparator.nullsFirst(Comparator.<String>naturalOrder()));
        return bookingRepository.findByOwnerId(ownerUid).stream()
                .sorted(ascending.reversed())
                .toList();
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
     * Owner cancellation of a HELD or CONFIRMED booking. A paid booking becomes REFUNDED and a
     * future slot goes back on sale.
     */
    public BookingDto cancelOwnerBooking(String ownerUid, String bookingId, String reason) {
        String cleanReason = normaliseCancelReason(reason, false);
        return cancelBooking(bookingId, CANCELLED_BY_OWNER, cleanReason, booking -> requireOwner(ownerUid, booking));
    }

    /**
     * Shared cancel transaction for the owner and clinic-admin flows. {@code authorizer} runs after
     * the existence check and before the state check, so 404 precedes 403, which precedes 409.
     */
    BookingDto cancelBooking(String bookingId, String cancelledBy, String cleanReason,
                             Consumer<BookingDto> authorizer) {
        DocumentReference bookingRef = bookingRepository.documentRef(bookingId);

        Transaction.Function<Void> work = tx -> {
            // --- reads (all before any write) ---
            DocumentSnapshot bookingSnap = tx.get(bookingRef).get();
            if (!bookingSnap.exists()) {
                throw bookingNotFound();
            }
            BookingDto booking = BookingRepository.fromSnapshot(bookingSnap);
            authorizer.accept(booking);
            if (!isCancellable(booking.status())) {
                throw new ApiException(HttpStatus.CONFLICT, "BOOKING_NOT_CANCELLABLE",
                        "Only a held or confirmed booking can be cancelled.");
            }
            DocumentReference slotRef = null;
            DocumentSnapshot slotSnap = null;
            if (booking.slotId() != null && !booking.slotId().isBlank() && !booking.slotId().contains("/")) {
                slotRef = timeSlotRepository.documentRef(booking.slotId());
                slotSnap = tx.get(slotRef).get();
            }

            // --- writes ---
            Map<String, Object> updates = new HashMap<>();
            updates.put("status", BookingStatus.CANCELLED.name());
            updates.put("cancelledBy", cancelledBy);
            updates.put("cancellationReason", cleanReason);
            updates.put("cancelledAt", FieldValue.serverTimestamp());
            if (PaymentStatus.PAID.name().equals(booking.paymentStatus())) {
                updates.put("paymentStatus", PaymentStatus.REFUNDED.name());
            }
            tx.update(bookingRef, updates);

            if (slotRef != null) {
                releaseFutureSlot(tx, slotRef, slotSnap, booking, Instant.now());
            }
            return null;
        };
        runTransactionUnwrapped(bookingRepository, work);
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

    /**
     * Runs a transaction and rethrows the innermost {@link ApiException} found in the failure's
     * cause chain, so 403/404/409 raised inside the transaction function reach the client as
     * themselves instead of a generic 500. Anything else propagates unchanged.
     */
    static <T> T runTransactionUnwrapped(BookingRepository repository, Transaction.Function<T> work) {
        try {
            return repository.runInTransaction(work);
        } catch (RuntimeException ex) {
            ApiException found = null;
            Throwable cause = ex;
            int guard = 0;
            while (cause != null && guard++ < 16) {
                if (cause instanceof ApiException apiException) {
                    found = apiException;
                }
                cause = cause.getCause() == cause ? null : cause.getCause();
            }
            if (found != null) {
                throw found;
            }
            throw ex;
        }
    }

    /**
     * Trims a cancellation reason. Optional reasons collapse to null when blank; required reasons
     * must be 3..300 characters. Mirrors the DTO annotations so the 422 does not depend on them.
     */
    static String normaliseCancelReason(String reason, boolean required) {
        String trimmed = reason == null ? "" : reason.trim();
        if (required) {
            if (trimmed.length() < MIN_REASON || trimmed.length() > MAX_CANCEL_REASON) {
                throw ManilaTime.invalid("reason must be between " + MIN_REASON + " and "
                        + MAX_CANCEL_REASON + " characters.");
            }
            return trimmed;
        }
        if (trimmed.length() > MAX_CANCEL_REASON) {
            throw ManilaTime.invalid("reason must be at most " + MAX_CANCEL_REASON + " characters.");
        }
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static boolean isCancellable(String status) {
        return BookingStatus.HELD.name().equals(status) || BookingStatus.CONFIRMED.name().equals(status);
    }

    /**
     * Puts the slot back on sale when its start is still in the future (Asia/Manila). The slot is
     * only touched when it still belongs to this booking: a HELD booking must be the holder, a
     * CONFIRMED booking must own a BOOKED slot. This stops a lapsed hold from wiping out a newer
     * booker's hold on the same slot.
     */
    private static void releaseFutureSlot(Transaction tx, DocumentReference slotRef, DocumentSnapshot slotSnap,
                                          BookingDto booking, Instant now) {
        if (slotSnap == null || !slotSnap.exists() || !isFutureSlot(booking, now)) {
            return;
        }
        TimeSlot slot = TimeSlotRepository.fromSnapshot(slotSnap);
        boolean heldByThisBooking = BookingStatus.HELD.name().equals(booking.status())
                && slot.status() == SlotStatus.HELD
                && booking.bookingId().equals(slot.heldByBookingId());
        boolean bookedByThisBooking = BookingStatus.CONFIRMED.name().equals(booking.status())
                && slot.status() == SlotStatus.BOOKED;
        if (!heldByThisBooking && !bookedByThisBooking) {
            return;
        }
        Map<String, Object> updates = new HashMap<>();
        updates.put("status", SlotStatus.AVAILABLE.name());
        updates.put("heldByBookingId", null);
        updates.put("holdExpiresAt", null);
        tx.update(slotRef, updates);
    }

    private static boolean isFutureSlot(BookingDto booking, Instant now) {
        if (booking.slotDate() == null || booking.slotStartTime() == null) {
            return false;
        }
        try {
            return ManilaTime.isFuture(
                    LocalDate.parse(booking.slotDate()), LocalTime.parse(booking.slotStartTime()), now);
        } catch (DateTimeParseException ex) {
            return false;
        }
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

    private OwnerSnapshot resolveOwner(String ownerUid, String authEmail) {
        Optional<UserDocument> user = userRepository.findByUid(ownerUid);
        String name = user.map(UserDocument::fullName).filter(value -> !value.isBlank()).orElse(null);
        String email = user.map(UserDocument::email).filter(value -> !value.isBlank()).orElse(null);
        if (email == null && authEmail != null && !authEmail.isBlank()) {
            email = authEmail.trim();
        }
        return new OwnerSnapshot(name, email);
    }

    private record OwnerSnapshot(String name, String email) {}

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
