package com.petcarenexus.controller;

import com.petcarenexus.dto.AdminCancelBookingRequest;
import com.petcarenexus.dto.BookingDto;
import com.petcarenexus.security.AuthUser;
import com.petcarenexus.service.AdminBookingService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Clinic admin operations queue. Role enforcement comes from {@code /api/admin/**} in SecurityConfig. */
@RestController
@RequestMapping("/api/admin/bookings")
public class AdminBookingController {

    private final AdminBookingService adminBookingService;

    public AdminBookingController(AdminBookingService adminBookingService) {
        this.adminBookingService = adminBookingService;
    }

    @GetMapping
    public List<BookingDto> list(
            @AuthenticationPrincipal AuthUser user,
            @RequestParam(required = false) String date,
            @RequestParam(required = false) String status) {
        return adminBookingService.listBookings(user, date, status);
    }

    @PostMapping("/{bookingId}/complete")
    public BookingDto complete(@AuthenticationPrincipal AuthUser user, @PathVariable String bookingId) {
        return adminBookingService.completeBooking(user, bookingId);
    }

    @PostMapping("/{bookingId}/cancel")
    public BookingDto cancel(
            @AuthenticationPrincipal AuthUser user,
            @PathVariable String bookingId,
            @RequestBody @Valid AdminCancelBookingRequest request) {
        return adminBookingService.cancelBooking(user, bookingId, request);
    }
}
