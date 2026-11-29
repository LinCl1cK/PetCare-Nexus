package com.petcarenexus.controller;

import com.petcarenexus.dto.CreatePetRequest;
import com.petcarenexus.dto.PetDto;
import com.petcarenexus.dto.UpdatePetRequest;
import com.petcarenexus.security.AuthUser;
import com.petcarenexus.service.PetService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/pets")
public class PetController {

    private final PetService petService;

    public PetController(PetService petService) {
        this.petService = petService;
    }

    @GetMapping
    public List<PetDto> list(@AuthenticationPrincipal AuthUser user) {
        return petService.listPets(user);
    }

    @PostMapping
    public ResponseEntity<PetDto> create(@AuthenticationPrincipal AuthUser user,
                                         @Valid @RequestBody CreatePetRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(petService.createPet(user, request));
    }

    @PatchMapping("/{petId}")
    public PetDto update(@AuthenticationPrincipal AuthUser user,
                         @PathVariable String petId,
                         @Valid @RequestBody UpdatePetRequest request) {
        return petService.updatePet(user, petId, request);
    }

    @DeleteMapping("/{petId}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal AuthUser user,
                                       @PathVariable String petId) {
        petService.deletePet(user, petId);
        return ResponseEntity.noContent().build();
    }
}
