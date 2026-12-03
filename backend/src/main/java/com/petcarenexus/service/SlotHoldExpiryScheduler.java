package com.petcarenexus.service;

import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Once a minute, expires overdue holds and returns their slots to the public list. */
@Component
public class SlotHoldExpiryScheduler {

    private static final Logger log = LoggerFactory.getLogger(SlotHoldExpiryScheduler.class);

    private final BookingService bookingService;

    public SlotHoldExpiryScheduler(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    @Scheduled(fixedRate = 60000)
    public void expireOverdueHolds() {
        int expired = 0;
        for (String bookingId : bookingService.findExpiredHoldIds(Instant.now())) {
            // One failing booking must not stop the rest; it is retried on the next run.
            try {
                if (bookingService.expireHold(bookingId)) {
                    expired++;
                }
            } catch (RuntimeException ex) {
                log.warn("Could not expire hold for booking {}", bookingId, ex);
            }
        }
        if (expired > 0) {
            log.info("Expired {} overdue slot hold(s)", expired);
        }
    }
}
