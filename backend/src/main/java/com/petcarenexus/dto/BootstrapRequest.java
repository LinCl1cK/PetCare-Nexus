package com.petcarenexus.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Size;

public record BootstrapRequest(
        @Size(max = 50, message = "First name must be at most 50 characters") String firstName,
        @Size(max = 50, message = "Last name must be at most 50 characters") String lastName,
        @Email(message = "Email must be valid")
        @Size(max = 254, message = "Email must be at most 254 characters") String email) {
}
