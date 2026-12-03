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
        String paidAt) {}
