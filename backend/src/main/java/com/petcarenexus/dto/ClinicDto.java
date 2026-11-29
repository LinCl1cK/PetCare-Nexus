package com.petcarenexus.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public record ClinicDto(
        String clinicId,
        String adminUid,
        String name,
        String address,
        double lat,
        double lng,
        String geohash,
        String geohash4,
        Map<String, DayHoursDto> openingHours,
        double consultationFee,
        List<String> specialties,
        String externalClinicCode,
        @JsonProperty("isActive") boolean isActive,
        Instant createdAt,
        Instant updatedAt) {}
