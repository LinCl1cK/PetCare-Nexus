package com.petcarenexus.integration.triage;

import java.util.List;

/** Result of classifying a symptom description, produced by Gemini or by the deterministic fallback. */
public record TriageAssessment(
        String urgency,
        String summary,
        List<String> possibleCauses,
        List<String> immediateActions,
        List<String> redFlags,
        String recommendedSpecialty,
        String disclaimer) {}
