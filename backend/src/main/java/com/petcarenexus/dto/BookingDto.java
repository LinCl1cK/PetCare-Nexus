package com.petcarenexus.dto;

public record BookingDto(
        String bookingId,
        String ownerId,
        String clinicId,
        String clinicName,
        String petId,
        String petName,
        String petvaxShareCode,
        String slotId,
        String slotDate,
        String slotStartTime,
        String slotEndTime,
        String reason,
        String triageSessionId,
        double consultationFee,
        String status,
        String paymentStatus,
        String holdExpiresAt,
        String createdAt,
        String mayaCheckoutId,
        String mayaPaymentId,
        String paidAt,
        String ownerName,
        String ownerEmail,
        String cancelledBy,
        String cancellationReason,
        String cancelledAt,
        String completedAt) {

    /** Copy with the owner snapshot fields replaced (used to enrich legacy Sprint 5-6 bookings). */
    public BookingDto withOwner(String name, String email) {
        return new BookingDto(
                bookingId, ownerId, clinicId, clinicName, petId, petName, petvaxShareCode,
                slotId, slotDate, slotStartTime, slotEndTime, reason, triageSessionId,
                consultationFee, status, paymentStatus, holdExpiresAt, createdAt,
                mayaCheckoutId, mayaPaymentId, paidAt,
                name, email, cancelledBy, cancellationReason, cancelledAt, completedAt);
    }
}
