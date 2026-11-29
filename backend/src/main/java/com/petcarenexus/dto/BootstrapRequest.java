package com.petcarenexus.dto;

import jakarta.validation.constraints.Size;

public record BootstrapRequest(
        @Size(max = 100, message = "Full name must be at most 100 characters") String fullName) {
}
