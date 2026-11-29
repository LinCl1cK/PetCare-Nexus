package com.petcarenexus.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record CreatePetRequest(
        @NotBlank @Size(max = 80) String name,
        @NotBlank @Size(max = 40) String species,
        @NotBlank @Size(max = 80) String breed,
        @NotNull LocalDate birthDate,
        @NotNull @DecimalMin(value = "0", inclusive = false) @DecimalMax("200") Double weightKg,
        @Size(max = 1000) String healthNotes,
        @Pattern(regexp = "^PV-[A-Z0-9]{4}-[A-Z0-9]{5}$", message = "must match PV-XXXX-XXXXX")
        String petvaxShareCode) {

    /** Normalization runs before bean validation: trim, blank -> null, uppercase PetVax code. */
    public CreatePetRequest {
        name = trim(name);
        species = trim(species);
        breed = trim(breed);
        healthNotes = blankToNull(healthNotes);
        petvaxShareCode = petvaxShareCode == null || petvaxShareCode.isBlank()
                ? null
                : petvaxShareCode.trim().toUpperCase();
    }

    private static String trim(String value) {
        return value == null ? null : value.trim();
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
