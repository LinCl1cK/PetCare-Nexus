package com.petcarenexus.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Clinic admin cancellation request. The reason is required (3..300 characters). */
public record AdminCancelBookingRequest(@NotBlank @Size(min = 3, max = 300) String reason) {}
