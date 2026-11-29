package com.petcarenexus.controller;

import com.petcarenexus.security.AuthUser;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Temporary controller used to verify CLINIC_ADMIN role-based access control.
 */
@RestController
@RequestMapping("/api/admin")
public class AdminController {

    @GetMapping("/ping")
    public ResponseEntity<Map<String, Object>> ping(@AuthenticationPrincipal AuthUser authUser) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("status", "OK");
        body.put("uid", authUser.uid());
        body.put("role", authUser.role().name());
        body.put("clinicId", authUser.clinicId());
        return ResponseEntity.ok(body);
    }
}
