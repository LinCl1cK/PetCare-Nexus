package com.petcarenexus.controller;

import com.petcarenexus.dto.CreateSlotsRequest;
import com.petcarenexus.dto.TimeSlotDto;
import com.petcarenexus.security.AuthUser;
import com.petcarenexus.service.ManilaTime;
import com.petcarenexus.service.SlotService;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Clinic admin slot management. Role enforcement comes from {@code /api/admin/**}. */
@RestController
@RequestMapping("/api/admin/slots")
public class AdminSlotController {

    private final SlotService slotService;

    public AdminSlotController(SlotService slotService) {
        this.slotService = slotService;
    }

    @GetMapping
    public List<TimeSlotDto> list(
            @AuthenticationPrincipal AuthUser user,
            @RequestParam(required = false) String date) {
        return slotService.getAdminSlots(user.clinicId(), ManilaTime.parseDateOrToday(date));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public List<TimeSlotDto> create(
            @AuthenticationPrincipal AuthUser user,
            @RequestBody CreateSlotsRequest request) {
        return slotService.createAdminSlots(user.clinicId(), request);
    }

    @DeleteMapping("/{slotId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal AuthUser user, @PathVariable String slotId) {
        slotService.deleteAdminSlot(user.clinicId(), slotId);
    }
}
