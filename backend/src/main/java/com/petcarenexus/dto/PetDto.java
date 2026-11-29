package com.petcarenexus.dto;

import java.time.Instant;

public record PetDto(
        String petId,
        String ownerId,
        String name,
        String species,
        String breed,
        String birthDate,
        double weightKg,
        String healthNotes,
        String petvaxShareCode,
        Instant createdAt,
        Instant updatedAt) {}
