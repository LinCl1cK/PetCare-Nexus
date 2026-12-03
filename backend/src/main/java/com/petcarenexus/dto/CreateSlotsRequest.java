package com.petcarenexus.dto;

/**
 * Single mode sends {@code date, startTime, endTime}. Batch mode sends
 * {@code date, rangeStart, rangeEnd, durationMinutes}. The two modes cannot be mixed.
 */
public record CreateSlotsRequest(
        String date,
        String startTime,
        String endTime,
        String rangeStart,
        String rangeEnd,
        Integer durationMinutes) {

    public boolean isBatch() {
        return rangeStart != null || rangeEnd != null || durationMinutes != null;
    }

    public boolean hasSingleFields() {
        return startTime != null || endTime != null;
    }
}
