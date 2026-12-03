package com.petcarenexus.controller;

import com.petcarenexus.dto.BookingDto;
import com.petcarenexus.dto.CheckoutSessionResponse;
import com.petcarenexus.dto.HoldBookingRequest;
import com.petcarenexus.security.AuthUser;
import com.petcarenexus.service.BookingService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Owner booking holds and Maya checkout. Role enforcement comes from {@code /api/**}. */
@RestController
@RequestMapping("/api/bookings")
public class BookingController {

    private final BookingService bookingService;

    public BookingController(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    @PostMapping("/hold")
    @ResponseStatus(HttpStatus.CREATED)
    public BookingDto hold(
            @AuthenticationPrincipal AuthUser user,
            @RequestBody HoldBookingRequest request) {
        return bookingService.holdSlot(user.uid(), request);
    }

    @GetMapping("/{bookingId}")
    public BookingDto get(@AuthenticationPrincipal AuthUser user, @PathVariable String bookingId) {
        return bookingService.getBooking(user.uid(), bookingId);
    }

    @PostMapping("/{bookingId}/checkout")
    public CheckoutSessionResponse checkout(@AuthenticationPrincipal AuthUser user, @PathVariable String bookingId) {
        return bookingService.createCheckoutSession(user.uid(), bookingId);
    }

    @PostMapping("/{bookingId}/verify-payment")
    public BookingDto verifyPayment(@AuthenticationPrincipal AuthUser user, @PathVariable String bookingId) {
        return bookingService.verifyPayment(user.uid(), bookingId);
    }

    @PostMapping("/{bookingId}/release")
    public BookingDto release(@AuthenticationPrincipal AuthUser user, @PathVariable String bookingId) {
        return bookingService.releaseHold(user.uid(), bookingId);
    }
}
