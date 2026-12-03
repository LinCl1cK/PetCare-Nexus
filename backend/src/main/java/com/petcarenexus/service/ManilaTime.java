package com.petcarenexus.service;

import com.petcarenexus.exception.ApiException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;

/** Date and time rules for clinic scheduling. All slot wall-clock values are Asia/Manila. */
public final class ManilaTime {

    public static final ZoneId ZONE = ZoneId.of("Asia/Manila");

    private static final Pattern DATE = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");
    private static final Pattern TIME = Pattern.compile("([01]\\d|2[0-3]):[0-5]\\d");
    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");

    private ManilaTime() {}

    public static LocalDate today() {
        return LocalDate.now(ZONE);
    }

    public static LocalDate parseDateOrToday(String value) {
        return value == null || value.isBlank() ? today() : parseDate(value);
    }

    public static LocalDate parseDate(String value) {
        if (value == null || !DATE.matcher(value).matches()) {
            throw invalid("date must use the YYYY-MM-DD format.");
        }
        try {
            return LocalDate.parse(value);
        } catch (DateTimeParseException ex) {
            throw invalid("date is not a real calendar date.");
        }
    }

    public static LocalTime parseTime(String value, String field) {
        if (value == null || !TIME.matcher(value).matches()) {
            throw invalid(field + " must use the 24-hour HH:mm format.");
        }
        return LocalTime.parse(value);
    }

    public static String format(LocalTime time) {
        return time.format(HH_MM);
    }

    /** True when the Manila wall-clock start is strictly after {@code now}. */
    public static boolean isFuture(LocalDate date, LocalTime start, Instant now) {
        return LocalDateTime.of(date, start).atZone(ZONE).toInstant().isAfter(now);
    }

    static ApiException invalid(String message) {
        return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "VALIDATION_ERROR", message);
    }
}
