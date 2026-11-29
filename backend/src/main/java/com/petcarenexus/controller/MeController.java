package com.petcarenexus.controller;

import com.petcarenexus.dto.BootstrapRequest;
import com.petcarenexus.dto.BootstrapResponse;
import com.petcarenexus.security.AuthUser;
import com.petcarenexus.service.MeService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/me")
public class MeController {

    private final MeService meService;

    public MeController(MeService meService) {
        this.meService = meService;
    }

    @PostMapping("/bootstrap")
    public ResponseEntity<BootstrapResponse> bootstrap(
            @AuthenticationPrincipal AuthUser authUser,
            @Valid @RequestBody(required = false) BootstrapRequest request) {
        BootstrapResponse response = meService.bootstrap(authUser, request != null ? request.fullName() : null);
        return ResponseEntity.ok(response);
    }
}
