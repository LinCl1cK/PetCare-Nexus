package com.petcarenexus.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/**
 * Partial update. A {@code null} field means "leave unchanged". For {@code healthNotes} and
 * {@code petvaxShareCode}, an empty string means "clear the value".
 */
public record UpdatePetRequest(
        @Size(min = 1, max = 80) String name,
        @Size(min = 1, max = 40) String species,
        @Size(min = 1, max = 80) String breed,
        LocalDate birthDate,
        @DecimalMin(value = "0", inclusive = false) @DecimalMax("200") Double weightKg,
        @Size(max = 1000) String healthNotes,
        @Pattern(regexp = "^$|^PV-[A-Z0-9]{4}-[A-Z0-9]{5}$", message = "must match PV-XXXX-XXXXX")
        String petvaxShareCode) {

    public UpdatePetRequest {
        name = trim(name);
        species = trim(species);
        breed = trim(breed);
        healthNotes = trim(healthNotes);
        petvaxShareCode = petvaxShareCode == null ? null : petvaxShareCode.trim().toUpperCase();
    }

    private static String trim(String value) {
        return value == null ? null : value.trim();
    }
}
