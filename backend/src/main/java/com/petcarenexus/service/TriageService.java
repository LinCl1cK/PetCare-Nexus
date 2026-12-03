package com.petcarenexus.service;

import com.petcarenexus.dto.PetDto;
import com.petcarenexus.dto.TriageRequest;
import com.petcarenexus.dto.TriageResponse;
import com.petcarenexus.exception.ApiException;
import com.petcarenexus.integration.triage.TriageAiClient;
import com.petcarenexus.integration.triage.TriageAssessment;
import com.petcarenexus.repository.PetRepository;
import com.petcarenexus.repository.TriageRepository;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class TriageService {

    private static final int SYMPTOMS_MIN = 10;
    private static final int SYMPTOMS_MAX = 1500;
    private static final int SPECIES_MAX = 40;

    private final PetRepository petRepository;
    private final TriageRepository triageRepository;
    private final TriageAiClient triageAiClient;

    public TriageService(
            PetRepository petRepository, TriageRepository triageRepository, TriageAiClient triageAiClient) {
        this.petRepository = petRepository;
        this.triageRepository = triageRepository;
        this.triageAiClient = triageAiClient;
    }

    public TriageResponse createTriage(String ownerId, TriageRequest request) {
        String symptoms = request.symptoms() == null ? "" : request.symptoms().trim();
        if (symptoms.length() < SYMPTOMS_MIN || symptoms.length() > SYMPTOMS_MAX) {
            throw fail(
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "VALIDATION_ERROR",
                    "Symptoms must be between " + SYMPTOMS_MIN + " and " + SYMPTOMS_MAX + " characters.");
        }
        String duration = blankToNull(request.duration());

        String petId = blankToNull(request.petId());
        String petName = null;
        String species;

        if (petId != null) {
            PetDto pet = petRepository
                    .findById(petId)
                    .orElseThrow(() -> fail(HttpStatus.NOT_FOUND, "PET_NOT_FOUND", "Pet not found."));
            if (!ownerId.equals(pet.ownerId())) {
                throw fail(HttpStatus.FORBIDDEN, "NOT_YOUR_PET", "You can only run triage for your own pets.");
            }
            // Stored pet data always wins over anything the client sent.
            petName = pet.name();
            species = pet.species();
        } else {
            species = blankToNull(request.species());
            if (species == null || species.length() > SPECIES_MAX) {
                throw fail(
                        HttpStatus.UNPROCESSABLE_ENTITY,
                        "VALIDATION_ERROR",
                        "Species is required (1 to " + SPECIES_MAX + " characters) when no pet is selected.");
            }
        }

        TriageAssessment assessment = triageAiClient.assess(species, petName, duration, symptoms);
        return triageRepository.create(ownerId, petId, petName, species, symptoms, duration, assessment);
    }

    public List<TriageResponse> history(String ownerId, int limit) {
        return triageRepository.findByOwnerId(ownerId, limit);
    }

    private static String blankToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    /** Single construction point for API errors, matching the ApiException used by PetService. */
    private static ApiException fail(HttpStatus status, String code, String message) {
        return new ApiException(status, code, message);
    }
}
