package com.petcarenexus.controller;

import com.petcarenexus.dto.ClinicSearchItemDto;
import com.petcarenexus.dto.PublicGeocodeResponse;
import com.petcarenexus.dto.TimeSlotDto;
import com.petcarenexus.service.ClinicSearchService;
import com.petcarenexus.service.ManilaTime;
import com.petcarenexus.service.SlotService;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Public (permitAll) clinic discovery endpoints. */
@RestController
@RequestMapping("/api/clinics")
public class ClinicController {

    private final ClinicSearchService clinicSearchService;

    private final SlotService slotService;

    public ClinicController(ClinicSearchService clinicSearchService, SlotService slotService) {
        this.clinicSearchService = clinicSearchService;
        this.slotService = slotService;
    }

    @GetMapping("/search")
    public List<ClinicSearchItemDto> search(
            @RequestParam double lat,
            @RequestParam double lng,
            @RequestParam(defaultValue = "15.0") double radiusKm,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "false") boolean openNow) {
        return clinicSearchService.search(lat, lng, radiusKm, q, openNow);
    }

    @GetMapping("/geocode")
    public PublicGeocodeResponse geocode(@RequestParam String address) {
        return clinicSearchService.geocode(address);
    }

    @GetMapping("/{clinicId}/slots")
    public List<TimeSlotDto> slots(
            @PathVariable String clinicId,
            @RequestParam(required = false) String date) {
        return slotService.getPublicClinicSlots(clinicId, ManilaTime.parseDateOrToday(date));
    }
}
