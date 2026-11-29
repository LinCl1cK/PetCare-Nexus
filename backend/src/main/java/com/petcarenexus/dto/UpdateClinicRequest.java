package com.petcarenexus.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * Partial update. {@code null} means "leave unchanged"; an empty {@code externalClinicCode}
 * clears the stored code. {@code openingHours} may contain any subset of days.
 */
public record UpdateClinicRequest(
        @Size(min = 1, max = 120) String name,
        @Size(min = 5, max = 250) String address,
        Map<String, @Valid @NotNull DayHoursDto> openingHours,
        @DecimalMin("0") Double consultationFee,
        @Size(max = 5) List<@NotNull @Size(min = 1, max = 40) String> specialties,
        @Pattern(regexp = "^$|^[A-Za-z0-9-]{2,32}$", message = "must be 2-32 letters, digits or hyphens")
        String externalClinicCode,
        @JsonProperty("isActive") Boolean isActive) {

    public UpdateClinicRequest {
        name = name == null ? null : name.trim();
        address = address == null ? null : address.trim();
        specialties = specialties == null
                ? null
                : specialties.stream().map(s -> s == null ? null : s.trim()).toList();
        externalClinicCode = externalClinicCode == null ? null : externalClinicCode.trim();
    }
}
