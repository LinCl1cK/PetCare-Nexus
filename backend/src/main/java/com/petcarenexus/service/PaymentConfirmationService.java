package com.petcarenexus.service;

import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.FieldValue;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Transaction;
import com.petcarenexus.domain.BookingStatus;
import com.petcarenexus.domain.PaymentStatus;
import com.petcarenexus.domain.SlotStatus;
import com.petcarenexus.dto.BookingDto;
import com.petcarenexus.exception.ApiException;
import com.petcarenexus.integration.maya.MayaCheckoutClient;
import com.petcarenexus.integration.maya.MayaCheckoutClient.CheckoutStatus;
import com.petcarenexus.repository.BookingRepository;
import com.petcarenexus.repository.TimeSlotRepository;
import com.petcarenexus.repository.TimeSlotRepository.TimeSlot;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ExecutionException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * Confirms a booking after Maya reports a successful payment. Shared by the webhook and by the
 * owner's verify-payment poll, so it never trusts a caller: payment state is always re-read from Maya.
 */
@Service
public class PaymentConfirmationService {

    private static final Logger log = LoggerFactory.getLogger(PaymentConfirmationService.class);

    private final Firestore firestore;
    private final BookingRepository bookingRepository;
    private final TimeSlotRepository timeSlotRepository;
    private final MayaCheckoutClient mayaCheckoutClient;

    public PaymentConfirmationService(Firestore firestore, BookingRepository bookingRepository,
                                      TimeSlotRepository timeSlotRepository,
                                      MayaCheckoutClient mayaCheckoutClient) {
        this.firestore = firestore;
        this.bookingRepository = bookingRepository;
        this.timeSlotRepository = timeSlotRepository;
        this.mayaCheckoutClient = mayaCheckoutClient;
    }

    /**
     * @param bookingIdHint  booking id (Maya's requestReferenceNumber), may be blank
     * @param checkoutIdHint Maya checkout id, may be blank
     * @return the latest booking; confirmed only when Maya itself reports PAYMENT_SUCCESS
     */
    public BookingDto confirmFromMayaCheckout(String bookingIdHint, String checkoutIdHint) {
        BookingDto booking = resolveBooking(bookingIdHint, checkoutIdHint);
        String bookingId = booking.bookingId();

        if (BookingStatus.CONFIRMED.name().equals(booking.status())
                && PaymentStatus.PAID.name().equals(booking.paymentStatus())) {
            return booking;
        }

        String checkoutId = isBlank(checkoutIdHint) ? booking.mayaCheckoutId() : checkoutIdHint.trim();
        if (isBlank(checkoutId)) {
            throw new ApiException(HttpStatus.CONFLICT, "CHECKOUT_NOT_STARTED",
                    "Checkout has not been started for this booking.");
        }

        // Server-to-server read: a spoofed webhook body cannot make Maya say a payment succeeded.
        CheckoutStatus status = mayaCheckoutClient.fetchCheckoutStatus(checkoutId);

        // The checkout must belong to this booking.
        boolean belongs = isBlank(status.requestReferenceNumber())
                ? checkoutId.equals(booking.mayaCheckoutId())
                : bookingId.equals(status.requestReferenceNumber());
        if (!belongs) {
            throw new ApiException(HttpStatus.CONFLICT, "CHECKOUT_MISMATCH",
                    "This payment does not belong to this booking.");
        }

        if (!status.isPaymentSuccess()) {
            return findExisting(bookingId);
        }

        String paymentId = isBlank(status.paymentId()) ? checkoutId : status.paymentId();
        DocumentReference bookingRef = bookingRepository.documentRef(bookingId);

        Transaction.Function<BookingDto> work = tx -> {
            // --- reads (all before any write) ---
            DocumentSnapshot bookingSnap = tx.get(bookingRef).get();
            if (!bookingSnap.exists()) {
                throw bookingNotFound();
            }
            BookingDto current = BookingRepository.fromSnapshot(bookingSnap);
            if (BookingStatus.CONFIRMED.name().equals(current.status())
                    && PaymentStatus.PAID.name().equals(current.paymentStatus())) {
                return current;
            }
            DocumentReference slotRef = timeSlotRepository.documentRef(current.slotId());
            DocumentSnapshot slotSnap = tx.get(slotRef).get();

            // --- checks ---
            if (!BookingStatus.HELD.name().equals(current.status())) {
                throw new ApiException(HttpStatus.CONFLICT, "BOOKING_NOT_HELD",
                        "This hold is no longer active, so the appointment could not be confirmed.");
            }
            TimeSlot slot = slotSnap.exists() ? TimeSlotRepository.fromSnapshot(slotSnap) : null;
            if (slot == null || slot.status() != SlotStatus.HELD || !bookingId.equals(slot.heldByBookingId())) {
                throw new ApiException(HttpStatus.CONFLICT, "SLOT_UNAVAILABLE",
                        "This time slot is no longer held for this booking.");
            }

            // --- writes ---
            Map<String, Object> bookingUpdates = new HashMap<>();
            bookingUpdates.put("status", BookingStatus.CONFIRMED.name());
            bookingUpdates.put("paymentStatus", PaymentStatus.PAID.name());
            bookingUpdates.put("mayaPaymentId", paymentId);
            bookingUpdates.put("paidAt", FieldValue.serverTimestamp());
            tx.update(bookingRef, bookingUpdates);

            Map<String, Object> slotUpdates = new HashMap<>();
            slotUpdates.put("status", SlotStatus.BOOKED.name());
            slotUpdates.put("heldByBookingId", null);
            slotUpdates.put("holdExpiresAt", null);
            tx.update(slotRef, slotUpdates);
            return null;
        };

        BookingDto alreadyConfirmed = runTransaction(work);
        if (alreadyConfirmed != null) {
            return alreadyConfirmed;
        }
        log.info("Booking {} confirmed from Maya checkout {}", bookingId, checkoutId);
        return findExisting(bookingId);
    }

    private BookingDto resolveBooking(String bookingIdHint, String checkoutIdHint) {
        if (!isBlank(bookingIdHint) && !bookingIdHint.contains("/")) {
            Optional<BookingDto> byId = bookingRepository.findById(bookingIdHint.trim());
            if (byId.isPresent()) {
                return byId.get();
            }
        }
        if (!isBlank(checkoutIdHint)) {
            Optional<BookingDto> byCheckout = bookingRepository.findByMayaCheckoutId(checkoutIdHint.trim());
            if (byCheckout.isPresent()) {
                return byCheckout.get();
            }
        }
        throw bookingNotFound();
    }

    /** Runs the transaction and surfaces an {@link ApiException} thrown inside it as itself. */
    private <T> T runTransaction(Transaction.Function<T> work) {
        try {
            return firestore.runTransaction(work).get();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR",
                    "Payment confirmation was interrupted.");
        } catch (ExecutionException ex) {
            Throwable cause = ex.getCause();
            while (cause != null) {
                if (cause instanceof ApiException apiException) {
                    throw apiException;
                }
                cause = cause.getCause();
            }
            log.error("Payment confirmation transaction failed", ex);
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR",
                    "Failed to confirm the payment.");
        }
    }

    private BookingDto findExisting(String bookingId) {
        return bookingRepository.findById(bookingId).orElseThrow(PaymentConfirmationService::bookingNotFound);
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static ApiException bookingNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "BOOKING_NOT_FOUND", "Booking not found.");
    }
}
