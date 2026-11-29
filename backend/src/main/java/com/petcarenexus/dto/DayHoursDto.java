package com.petcarenexus.dto;

import jakarta.validation.constraints.Pattern;

public record DayHoursDto(
        @Pattern(regexp = "^([01]\\d|2[0-3]):[0-5]\\d$", message = "must be HH:mm") String open,
        @Pattern(regexp = "^([01]\\d|2[0-3]):[0-5]\\d$", message = "must be HH:mm") String close,
        boolean closed) {}
