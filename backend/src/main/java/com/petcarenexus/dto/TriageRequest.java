package com.petcarenexus.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Body of {@code POST /api/triage}.
 *
 * <p>Trimmed-length rules (symptoms 10..1500, species 1..40 when no pet is selected) are enforced in
 * {@code TriageService} so surrounding whitespace never causes a false rejection. The {@code @Size}
 * limits here are only coarse payload guards.
 */
public record TriageRequest(
        @Size(max = 128) String petId,
        @Size(max = 40) String species,
        @NotBlank @Size(max = 5000) String symptoms,
        @Size(max = 60) String duration) {}
