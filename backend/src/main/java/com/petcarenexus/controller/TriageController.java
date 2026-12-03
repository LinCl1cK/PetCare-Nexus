package com.petcarenexus.controller;

import com.petcarenexus.dto.TriageRequest;
import com.petcarenexus.dto.TriageResponse;
import com.petcarenexus.security.AuthUser;
import com.petcarenexus.service.TriageService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Owner-only; protected by {@code .requestMatchers("/api/**").hasRole("OWNER")} in SecurityConfig. */
@RestController
@RequestMapping("/api/triage")
public class TriageController {

    private static final int MIN_LIMIT = 1;
    private static final int MAX_LIMIT = 20;

    private final TriageService triageService;

    public TriageController(TriageService triageService) {
        this.triageService = triageService;
    }

    @PostMapping
    public ResponseEntity<TriageResponse> create(
            @AuthenticationPrincipal AuthUser authUser, @Valid @RequestBody TriageRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(triageService.createTriage(authUser.uid(), request));
    }

    @GetMapping("/history")
    public List<TriageResponse> history(
            @AuthenticationPrincipal AuthUser authUser, @RequestParam(defaultValue = "5") int limit) {
        int clamped = Math.max(MIN_LIMIT, Math.min(MAX_LIMIT, limit));
        return triageService.history(authUser.uid(), clamped);
    }
}
