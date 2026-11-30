package com.petcarenexus.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;
import java.util.Map;

/** Public clinic search result. {@code distanceKm} is rounded to one decimal place. */
public record ClinicSearchItemDto(
        String clinicId,
        String name,
        String address,
        double lat,
        double lng,
        double distanceKm,
        Map<String, DayHoursDto> openingHours,
        @JsonProperty("isOpenNow") boolean isOpenNow,
        double consultationFee,
        List<String> specialties,
        String externalClinicCode) {}
