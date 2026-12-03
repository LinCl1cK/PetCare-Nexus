package com.petcarenexus.dto;

public record TimeSlotDto(
        String slotId,
        String clinicId,
        String date,
        String startTime,
        String endTime,
        String status,
        String heldByBookingId,
        String holdExpiresAt) {}
