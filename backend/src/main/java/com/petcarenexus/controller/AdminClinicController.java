package com.petcarenexus.controller;

import com.petcarenexus.dto.ClinicDto;
import com.petcarenexus.dto.ClaimAdminRequest;
import com.petcarenexus.dto.ClaimAdminResponse;
import com.petcarenexus.dto.CreateClinicRequest;
import com.petcarenexus.dto.UpdateClinicRequest;
import com.petcarenexus.integration.maps.GeocodingClient.LatLng;
import com.petcarenexus.security.AuthUser;
import com.petcarenexus.service.ClinicService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/clinic")
public class AdminClinicController {

    private final ClinicService clinicService;

    public AdminClinicController(ClinicService clinicService) {
        this.clinicService = clinicService;
    }

    @PostMapping("/validate-invite")
    public ResponseEntity<Void> validateInvite(@Valid @RequestBody ClaimAdminRequest request) {
        clinicService.validateAdminInvite(request.inviteCode());
        return ResponseEntity.ok().build();
    }

    @PostMapping("/claim")
    public ClaimAdminResponse claim(@AuthenticationPrincipal AuthUser user,
                                    @Valid @RequestBody ClaimAdminRequest request) {
        return clinicService.claimAdminInvite(user, request);
    }

    @GetMapping("/geocode")
    public LatLng previewGeocode(@RequestParam String address) {
        return clinicService.previewGeocode(address);
    }

    @GetMapping
    public ClinicDto get(@AuthenticationPrincipal AuthUser user) {
        return clinicService.getClinic(user);
    }

    @PostMapping
    public ResponseEntity<ClinicDto> create(@AuthenticationPrincipal AuthUser user,
                                            @Valid @RequestBody CreateClinicRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(clinicService.createClinic(user, request));
    }

    @PatchMapping
    public ClinicDto update(@AuthenticationPrincipal AuthUser user,
                            @Valid @RequestBody UpdateClinicRequest request) {
        return clinicService.updateClinic(user, request);
    }
}
