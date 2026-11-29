package com.petcarenexus.dto;

import com.petcarenexus.domain.UserRole;

public record BootstrapResponse(
        String uid,
        String firstName,
        String lastName,
        String fullName,
        String email,
        UserRole role,
        String clinicId,
        String createdAt) {
}
