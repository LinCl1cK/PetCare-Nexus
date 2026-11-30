package com.petcarenexus.dto;

/** Response of {@code GET /api/clinics/geocode}. */
public record PublicGeocodeResponse(String address, double lat, double lng) {}
