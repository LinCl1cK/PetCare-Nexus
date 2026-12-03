package com.petcarenexus.service;

import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.FieldValue;
import com.google.cloud.firestore.QuerySnapshot;
import com.google.cloud.firestore.Transaction;
import com.petcarenexus.domain.SlotStatus;
import com.petcarenexus.dto.ClinicDto;
import com.petcarenexus.dto.CreateSlotsRequest;
import com.petcarenexus.dto.TimeSlotDto;
import com.petcarenexus.exception.ApiException;
import com.petcarenexus.repository.ClinicRepository;
import com.petcarenexus.repository.TimeSlotRepository;
import com.petcarenexus.repository.TimeSlotRepository.TimeSlot;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class SlotService {

    private static final int MIN_DURATION = 15;
    private static final int MAX_DURATION = 120;

    private final TimeSlotRepository timeSlotRepository;
    private final ClinicRepository clinicRepository;

    public SlotService(TimeSlotRepository timeSlotRepository, ClinicRepository clinicRepository) {
        this.timeSlotRepository = timeSlotRepository;
        this.clinicRepository = clinicRepository;
    }

    public List<TimeSlotDto> getAdminSlots(String clinicId, LocalDate date) {
        requireAdminClinic(clinicId);
        Instant now = Instant.now();
        String day = date.toString();
        return timeSlotRepository.findByClinicId(clinicId).stream()
                .filter(slot -> day.equals(slot.date()))
                .sorted(byStartTime())
                .map(slot -> toDto(slot, now))
                .toList();
    }

    public List<TimeSlotDto> createAdminSlots(String clinicId, CreateSlotsRequest request) {
        requireAdminClinic(clinicId);
        if (request == null) {
            throw ManilaTime.invalid("A request body is required.");
        }
        LocalDate date = ManilaTime.parseDate(request.date());
        List<Interval> proposed = proposedIntervals(request);

        Instant now = Instant.now();
        if (date.isBefore(ManilaTime.today())) {
            throw ManilaTime.invalid("date cannot be in the past.");
        }
        if (!ManilaTime.isFuture(date, proposed.get(0).start(), now)) {
            throw ManilaTime.invalid("Start time has already passed in Philippine time.");
        }

        // The overlap query runs inside the transaction so two concurrent requests cannot both pass.
        Transaction.Function<List<TimeSlot>> work = tx -> {
            QuerySnapshot snapshot = tx.get(timeSlotRepository.clinicQuery(clinicId)).get();
            List<TimeSlot> sameDay = TimeSlotRepository.fromQuery(snapshot).stream()
                    .filter(slot -> date.toString().equals(slot.date()))
                    .toList();
            for (Interval interval : proposed) {
                for (TimeSlot existing : sameDay) {
                    if (overlaps(existing, interval)) {
                        throw new ApiException(HttpStatus.CONFLICT, "SLOT_OVERLAP",
                                "The slot " + ManilaTime.format(interval.start()) + "-"
                                        + ManilaTime.format(interval.end())
                                        + " overlaps the existing slot " + existing.startTime() + "-"
                                        + existing.endTime() + ". No slots were added.");
                    }
                }
            }

            List<TimeSlot> created = new ArrayList<>();
            for (Interval interval : proposed) {
                DocumentReference ref = timeSlotRepository.newDocumentRef();
                String start = ManilaTime.format(interval.start());
                String end = ManilaTime.format(interval.end());
                Map<String, Object> doc = new HashMap<>();
                doc.put("clinicId", clinicId);
                doc.put("date", date.toString());
                doc.put("startTime", start);
                doc.put("endTime", end);
                doc.put("status", SlotStatus.AVAILABLE.name());
                doc.put("heldByBookingId", null);
                doc.put("holdExpiresAt", null);
                doc.put("createdAt", FieldValue.serverTimestamp());
                tx.create(ref, doc);
                created.add(new TimeSlot(ref.getId(), clinicId, date.toString(), start, end,
                        SlotStatus.AVAILABLE, null, null));
            }
            return created;
        };

        return timeSlotRepository.runInTransaction(work).stream()
                .map(slot -> toDto(slot, now))
                .toList();
    }

    public void deleteAdminSlot(String clinicId, String slotId) {
        requireAdminClinic(clinicId);
        DocumentReference ref = timeSlotRepository.documentRef(slotId);

        Transaction.Function<Void> work = tx -> {
            DocumentSnapshot snapshot = tx.get(ref).get();
            if (!snapshot.exists()) {
                throw new ApiException(HttpStatus.NOT_FOUND, "SLOT_NOT_FOUND", "Time slot not found.");
            }
            TimeSlot slot = TimeSlotRepository.fromSnapshot(snapshot);
            if (!clinicId.equals(slot.clinicId())) {
                throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN",
                        "This time slot belongs to another clinic.");
            }
            if (!slot.isOpen(Instant.now())) {
                throw new ApiException(HttpStatus.CONFLICT, "SLOT_NOT_AVAILABLE",
                        "Held or booked slots cannot be deleted.");
            }
            tx.delete(ref);
            return null;
        };
        timeSlotRepository.runInTransaction(work);
    }

    public List<TimeSlotDto> getPublicClinicSlots(String clinicId, LocalDate date) {
        clinicRepository.findById(clinicId)
                .filter(ClinicDto::isActive)
                .orElseThrow(SlotService::clinicNotFound);
        Instant now = Instant.now();
        String day = date.toString();
        return timeSlotRepository.findByClinicId(clinicId).stream()
                .filter(slot -> day.equals(slot.date()))
                .filter(slot -> slot.isOpen(now))
                .filter(slot -> startsAfter(date, slot, now))
                .sorted(byStartTime())
                .map(slot -> toDto(slot, now))
                .toList();
    }

    private static List<Interval> proposedIntervals(CreateSlotsRequest request) {
        if (!request.isBatch()) {
            LocalTime start = ManilaTime.parseTime(request.startTime(), "startTime");
            LocalTime end = ManilaTime.parseTime(request.endTime(), "endTime");
            if (!start.isBefore(end)) {
                throw ManilaTime.invalid("startTime must be earlier than endTime.");
            }
            return List.of(new Interval(start, end));
        }
        if (request.hasSingleFields()) {
            throw ManilaTime.invalid("Send either startTime/endTime or a batch range, not both.");
        }
        LocalTime rangeStart = ManilaTime.parseTime(request.rangeStart(), "rangeStart");
        LocalTime rangeEnd = ManilaTime.parseTime(request.rangeEnd(), "rangeEnd");
        Integer duration = request.durationMinutes();
        if (duration == null || duration < MIN_DURATION || duration > MAX_DURATION) {
            throw ManilaTime.invalid("durationMinutes must be between " + MIN_DURATION + " and "
                    + MAX_DURATION + ".");
        }
        if (!rangeStart.isBefore(rangeEnd)) {
            throw ManilaTime.invalid("rangeStart must be earlier than rangeEnd.");
        }
        // Minute arithmetic avoids LocalTime wrapping past midnight. A trailing partial slot is dropped.
        int first = rangeStart.toSecondOfDay() / 60;
        int last = rangeEnd.toSecondOfDay() / 60;
        List<Interval> intervals = new ArrayList<>();
        for (int minute = first; minute + duration <= last; minute += duration) {
            intervals.add(new Interval(
                    LocalTime.ofSecondOfDay(minute * 60L),
                    LocalTime.ofSecondOfDay((minute + duration) * 60L)));
        }
        if (intervals.isEmpty()) {
            throw ManilaTime.invalid("The time range is shorter than one slot.");
        }
        return intervals;
    }

    /** Zero-padded HH:mm strings order the same way as the times they represent. */
    private static boolean overlaps(TimeSlot existing, Interval proposed) {
        return existing.startTime().compareTo(ManilaTime.format(proposed.end())) < 0
                && ManilaTime.format(proposed.start()).compareTo(existing.endTime()) < 0;
    }

    private static boolean startsAfter(LocalDate date, TimeSlot slot, Instant now) {
        return ManilaTime.isFuture(date, LocalTime.parse(slot.startTime()), now);
    }

    private static Comparator<TimeSlot> byStartTime() {
        return Comparator.comparing(TimeSlot::startTime);
    }

    private static TimeSlotDto toDto(TimeSlot slot, Instant now) {
        boolean stale = slot.isHoldExpired(now);
        SlotStatus status = stale ? SlotStatus.AVAILABLE : slot.status();
        return new TimeSlotDto(
                slot.slotId(),
                slot.clinicId(),
                slot.date(),
                slot.startTime(),
                slot.endTime(),
                status.name(),
                stale ? null : slot.heldByBookingId(),
                stale || slot.holdExpiresAt() == null ? null : slot.holdExpiresAt().toString());
    }

    private static void requireAdminClinic(String clinicId) {
        if (clinicId == null || clinicId.isBlank()) {
            throw clinicNotFound();
        }
    }

    private static ApiException clinicNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "CLINIC_NOT_FOUND", "Clinic not found.");
    }

    private record Interval(LocalTime start, LocalTime end) {}
}
