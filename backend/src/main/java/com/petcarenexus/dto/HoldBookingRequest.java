package com.petcarenexus.dto;

public record HoldBookingRequest(
        String clinicId,
        String slotId,
        String petId,
        String reason,
        String triageSessionId) {}
