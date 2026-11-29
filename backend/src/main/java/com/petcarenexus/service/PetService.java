package com.petcarenexus.service;

import com.petcarenexus.dto.CreatePetRequest;
import com.petcarenexus.dto.PetDto;
import com.petcarenexus.dto.UpdatePetRequest;
import com.petcarenexus.exception.ApiException;
import com.petcarenexus.repository.PetRepository;
import com.petcarenexus.security.AuthUser;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class PetService {

    private static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Manila");

    private final PetRepository petRepository;

    public PetService(PetRepository petRepository) {
        this.petRepository = petRepository;
    }

    public List<PetDto> listPets(AuthUser user) {
        return petRepository.findByOwnerId(user.uid());
    }

    public PetDto createPet(AuthUser user, CreatePetRequest request) {
        requireNotFuture(request.birthDate());

        Map<String, Object> data = new HashMap<>();
        data.put("ownerId", user.uid());
        data.put("name", request.name());
        data.put("species", request.species());
        data.put("breed", request.breed());
        data.put("birthDate", request.birthDate().toString());
        data.put("weightKg", request.weightKg());
        data.put("healthNotes", request.healthNotes());
        data.put("petvaxShareCode", request.petvaxShareCode());
        return petRepository.create(data);
    }

    public PetDto updatePet(AuthUser user, String petId, UpdatePetRequest request) {
        loadOwnedPet(user, petId);

        Map<String, Object> updates = new HashMap<>();
        if (request.name() != null) updates.put("name", request.name());
        if (request.species() != null) updates.put("species", request.species());
        if (request.breed() != null) updates.put("breed", request.breed());
        if (request.birthDate() != null) {
            requireNotFuture(request.birthDate());
            updates.put("birthDate", request.birthDate().toString());
        }
        if (request.weightKg() != null) updates.put("weightKg", request.weightKg());
        if (request.healthNotes() != null) {
            updates.put("healthNotes", request.healthNotes().isEmpty() ? null : request.healthNotes());
        }
        if (request.petvaxShareCode() != null) {
            updates.put("petvaxShareCode",
                    request.petvaxShareCode().isEmpty() ? null : request.petvaxShareCode());
        }
        return petRepository.update(petId, updates);
    }

    public void deletePet(AuthUser user, String petId) {
        loadOwnedPet(user, petId);
        petRepository.delete(petId);
    }

    private PetDto loadOwnedPet(AuthUser user, String petId) {
        PetDto pet = petRepository.findById(petId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "PET_NOT_FOUND", "Pet not found."));
        if (pet.ownerId() == null || !pet.ownerId().equals(user.uid())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "NOT_YOUR_PET", "You do not own this pet.");
        }
        return pet;
    }

    private static void requireNotFuture(LocalDate birthDate) {
        if (birthDate.isAfter(LocalDate.now(CLINIC_ZONE))) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_ERROR",
                    "birthDate must not be in the future.");
        }
    }
}
