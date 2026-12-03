package com.petcarenexus.dto;

import jakarta.validation.constraints.Size;

/** Owner cancellation request. The reason is optional. */
public record CancelBookingRequest(@Size(max = 300) String reason) {}
