package com.petcarenexus.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;

public record CreateClinicRequest(
        @NotBlank @Size(max = 120) String name,
        @NotBlank @Size(min = 5, max = 250) String address,
        @NotNull Map<String, @Valid @NotNull DayHoursDto> openingHours,
        @NotNull @DecimalMin("0") Double consultationFee,
        @Size(max = 5) List<@NotBlank @Size(max = 40) String> specialties,
        @Pattern(regexp = "^[A-Za-z0-9-]{2,32}$", message = "must be 2-32 letters, digits or hyphens")
        String externalClinicCode) {

    public CreateClinicRequest {
        name = name == null ? null : name.trim();
        address = address == null ? null : address.trim();
        specialties = specialties == null
                ? List.of()
                : specialties.stream().map(s -> s == null ? null : s.trim()).toList();
        externalClinicCode = externalClinicCode == null || externalClinicCode.isBlank()
                ? null
                : externalClinicCode.trim();
    }
}
