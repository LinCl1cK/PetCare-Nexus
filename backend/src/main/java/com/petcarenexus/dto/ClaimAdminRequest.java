package com.petcarenexus.dto;

import jakarta.validation.constraints.NotBlank;

public record ClaimAdminRequest(@NotBlank String inviteCode) {
}
