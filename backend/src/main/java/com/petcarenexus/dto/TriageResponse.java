package com.petcarenexus.dto;

import java.util.List;

public record TriageResponse(
        String sessionId,
        String petId,
        String petName,
        String species,
        String symptoms,
        String duration,
        String urgency,
        String summary,
        List<String> possibleCauses,
        List<String> immediateActions,
        List<String> redFlags,
        String recommendedSpecialty,
        String disclaimer,
        String createdAt) {}
