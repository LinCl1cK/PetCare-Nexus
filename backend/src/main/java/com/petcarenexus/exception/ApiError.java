package com.petcarenexus.exception;

import org.springframework.http.HttpStatus;

import java.time.Instant;
import java.util.Map;

public record ApiError(String timestamp, int status, String code, String message, Map<String, String> details) {

    public static ApiError of(HttpStatus status, String code, String message, Map<String, String> details) {
        return new ApiError(Instant.now().toString(), status.value(), code, message, details);
    }
}
