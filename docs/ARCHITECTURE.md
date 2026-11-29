# PetCare Nexus: System Architecture & UI Wireframes

**Date:** Nov 28, 2026 · **Author:** `@renza`

> **Source Note:** Part 1 was checked against SRS Version 2.0 (Autentico, Nov 28, 2026): scope, roles, `external_clinic_code`, `petvax_share_code`, the 15-minute hold, and the PayMongo webhook all match. Part 1 deliberately departs from the SRS stack (Firestore, React, Firebase Auth instead of JPA, Thymeleaf, BCrypt), and the list of SRS updates this causes is at the end of Part 1. One wording gap: SRS FR-3.2 names the triage levels "emergency, schedule soon, monitor at home", while this document uses `EMERGENCY` / `URGENT` / `ROUTINE`. Part 2 summarizes the 114 UI wireframes (57 screens and state sheets).

---

## Part 1: Full-Stack System Architecture & Implementation Plan

### 1. High-Level Architecture & Auth Flow

A React SPA signs users in with Firebase Auth and sends the ID token to a Spring Boot REST API, which verifies it and is the only component that touches Cloud Firestore.

```text
React SPA (Vite)  ──Bearer ID token──►  Spring Boot REST API  ──Admin SDK──►  Cloud Firestore
  │  Firebase JS SDK (sign-in only)        │  Spring Security filter           (PetCare Nexus project)
  │  Google Maps JS + Geolocation          │  RestClient ─► Google Geocoding
  ▼                                        │  RestClient ─► PayMongo Checkout
Firebase Auth (same PetCare project)       │  RestClient ─► LLM Triage API
                                           ▲
                          PayMongo ──POST /api/webhooks/paymongo (HMAC)
```

#### Token Flow
1. React signs the user in with the Firebase JS SDK (email/password or Google).
2. An Axios request interceptor calls `await auth.currentUser.getIdToken()` and sets `Authorization: Bearer <token>`. The SDK refreshes it automatically before expiry (about 1 hour).
3. A Spring `OncePerRequestFilter` extracts the token and calls `FirebaseAuth.getInstance().verifyIdToken(token)`. It builds an `Authentication` with `ROLE_OWNER` or `ROLE_CLINIC_ADMIN` from the token's custom `role` claim. The API is stateless, with no sessions or CSRF cookies.

#### SecurityFilterChain Rules
* **`permitAll`:** `GET /api/clinics/search`, `GET /api/clinics/*/slots`, and `POST /api/webhooks/paymongo` (protected by HMAC instead).
* **`/api/admin/**`:** Requires `CLINIC_ADMIN`.
* **Everything else:** Requires `OWNER`.
* Method-level `@PreAuthorize` plus ownership checks (`appointment.ownerId == uid`, `clinicId` claim `== appointment.clinicId`).

#### Role Assignment (Never Trust the Client)
* After sign-up, `POST /api/me/bootstrap` creates `users/{uid}` and sets the claim `{role:"OWNER"}` with `setCustomUserClaims`.
* Clinic admins are onboarded with a one-time invite code (`POST /api/admin/clinic/claim`). The backend sets `{role:"CLINIC_ADMIN", clinicId}`, and React then calls `getIdToken(true)` to pick up the new claims.
* Firestore security rules are `allow read, write: if false`. All data access goes through Spring.

```java
// security/FirebaseTokenFilter.java (core)
FirebaseToken t = FirebaseAuth.getInstance().verifyIdToken(bearer);
String role = (String) t.getClaims().getOrDefault("role", "OWNER");
var auth = new UsernamePasswordAuthenticationToken(
    new AuthUser(t.getUid(), (String) t.getClaims().get("clinicId")), null,
    List.of(new SimpleGrantedAuthority("ROLE_" + role)));
SecurityContextHolder.getContext().setAuthentication(auth);
```

> **Separation from PetVax Tracker:** Use a new Firebase project with its own service-account JSON, kept in Secret Manager or env vars. Do not share a project, tokens, or Firestore with the Android app. `petvax_share_code` and `external_clinic_code` remain plain nullable strings.

---

### 2. Cloud Firestore Data Model (Separate Firebase Project)

| Collection | Doc ID | Key Fields |
| :--- | :--- | :--- |
| `users` | Firebase `uid` | `fullName`, `email`, `role`, `clinicId?`, `createdAt` |
| `clinics` | auto | `adminUid`, `name`, `address`, `latitude`, `longitude`, `geohash`, `geohash4`, `operatingHours`, `consultationFee`, `specialties[]?`, `externalClinicCode?`, `isActive` |
| `pets` | auto | `ownerId`, `name`, `species`, `breed`, `birthDate`, `weightKg`, `healthNotes`, `petvaxShareCode?` |
| `triageSessions` | auto | `ownerId`, `petId`, `symptomsText`, `urgency` (`EMERGENCY`/`URGENT`/`ROUTINE`), `recommendation`, `createdAt` |
| `timeSlots` | auto | `clinicId`, `startAt`, `endAt`, `status` (`AVAILABLE`/`HELD`/`BOOKED`/`BLOCKED`), `heldUntil?`, `heldBy?`, `appointmentId?` |
| `appointments` | auto | `bookingRef`, `ownerId`, `petId`, `clinicId`, `slotId`, `triageId?`, `status`, `reason`, `petvaxShareCode?`, `createdAt` |
| `payments` | `= appointmentId` | `amount`, `platformFee`, `method`, `checkoutSessionId`, `checkoutUrl`, `providerPaymentId?`, `receiptNo?`, `status`, `paidAt?` |
| `webhookEvents` | PayMongo `event.id` | `type`, `receivedAt`, `processedAt` |
| `counters` | `booking-YYYYMMDD`, `receipt-YYYYMMDD` | `next` (per-day sequence for `bookingRef` and `receiptNo`) |

* **Appointment status values:** `PENDING_PAYMENT`, `CONFIRMED`, `CHECKED_IN`, `CANCELLED`, `COMPLETED`, `EXPIRED`, and `REFUND_REVIEW`.
* **Payment status values:** `PENDING` and `PAID`. Using `appointmentId` as the payment doc ID gives the 1:1 relationship automatically.

#### Field Rules
* **Walk-ins are out of scope.** Every appointment has a non-null `slotId` and goes through the slot lifecycle (`AVAILABLE` -> `HELD` -> `BOOKED`). Clinic admins create and block slots, never appointments, and the admin queue lists only slot-based bookings.
* **`bookingRef`** is required and unique. The server generates it inside the hold transaction as `PCN-YYYY-MMDD-NNN` (appointment date plus a per-day sequence from `counters/booking-YYYYMMDD`, e.g., `PCN-2026-1207-014`).
* **`receiptNo` and `providerPaymentId`** are null until payment is confirmed. The webhook transaction sets `receiptNo` as `RCPT-YYYY-MMDD-NNN` (paid date plus a sequence from `counters/receipt-YYYYMMDD`) and `providerPaymentId` from the PayMongo payment ID in the event.
* **`platformFee`** is a number in PHP, default `0`. `amount` is the total charged (consultation fee + `platformFee`), shown as "Total paid" on the receipt.
* **`specialties[]`** is optional: up to 5 short labels such as `"General care"` or `"Emergency"`. It is display-only plus an optional search filter, and an empty or missing value is valid.
* **`healthNotes`** stays the single free-text field for allergies and conditions. The UI labels it `"Allergies & health notes"` in Screens 2.6 and 2.7, and there is no separate allergies field.
* **Status transitions:** The admin moves `CONFIRMED` -> `CHECKED_IN` -> `COMPLETED`, and may also go `CONFIRMED` -> `COMPLETED` directly. Cancellation by the owner or the admin follows the rule in Section 4 (slot released, paid bookings go to `REFUND_REVIEW`). Any other move is rejected with `INVALID_TRANSITION`.

#### Composite Indexes
*(Equality filters on several fields need no index)*
* `timeSlots`: `clinicId` ASC, `status` ASC, `startAt` ASC (list open slots)
* `timeSlots`: `status` ASC, `heldUntil` ASC (expiry sweep)
* `appointments`: `clinicId` ASC, `status` ASC, `createdAt` DESC (admin queue)
* `appointments`: `ownerId` ASC, `createdAt` DESC (owner dashboard)
* `triageSessions`: `ownerId` ASC, `createdAt` DESC

#### Radius Search
Firestore has no native radius query, so the SRS's SQL Haversine changes. On clinic save, geocode the address and store `geohash4` (a precision-4 cell is about $39 \times 19\text{ km}$). A search takes the user's cell plus its 8 neighbours, runs `where isActive == true and geohash4 in [9 cells]` (the `in` limit is 30), then filters with a Java Haversine $\le 15\text{ km}$ and sorts by distance. For a small MVP clinic set, you could instead cache all active clinics in memory. The Java library `ch.hsr:geohash` handles neighbours.

#### Slot Locking
Replaces JPA `@Version`. Firestore transactions give the same guarantee: atomic read-then-write, with retry on contention. Server SDKs such as the Java Admin SDK lock documents they read (pessimistic), whereas client SDKs are optimistic. Either way a double booking cannot commit.

```java
// service/BookingService.java
return firestore.runTransaction(tx -> {
  DocumentSnapshot slot = tx.get(slotRef).get();            // all reads first
  Instant now = Instant.now();
  boolean free = "AVAILABLE".equals(slot.getString("status"))
      || ("HELD".equals(slot.getString("status"))
          && slot.getTimestamp("heldUntil").toDate().toInstant().isBefore(now));
  if (!free) throw new SlotUnavailableException();          // -> HTTP 409
  tx.update(slotRef, Map.of("status","HELD","heldBy",uid,"appointmentId",apptRef.getId(),
      "heldUntil", Timestamp.of(Date.from(now.plus(15, ChronoUnit.MINUTES)))));
  tx.set(apptRef, appt /* PENDING_PAYMENT */);
  tx.set(payRef, pay  /* PENDING */);
  return new HoldResult(apptRef.getId(), heldUntil);
}).get();
```

#### Transaction & Expiry Rules
* **No external HTTP calls inside a transaction.** Transactions can retry, so they must have no side effects. The sequence is: transaction 1 holds the slot and creates the pending documents, then the PayMongo Checkout Session is created, then a plain write stores `checkoutUrl`. If PayMongo fails, a compensating transaction releases the slot.
* **Webhook transaction:** In one `runTransaction`, `tx.create(webhookEvents/{eventId})` (an `ALREADY_EXISTS` error means a duplicate, so return `200` and do nothing), set the payment to `PAID`, the slot to `BOOKED`, and the appointment to `CONFIRMED`.
* **Late payment:** If the hold expired and someone else now holds or has booked the slot, set the appointment to `REFUND_REVIEW` instead of overwriting.
* **Expiry:** An `@Scheduled` job runs every minute on `status == HELD && heldUntil < now`, releasing each slot in its own transaction and setting the appointment to `EXPIRED`. The hold transaction also treats an expired `HELD` slot as free, so correctness doesn't depend on the scheduler running.

---

### 3. Folder Structure & Theme

#### Spring Boot (`com.petcarenexus`)
```text
src/main/java/com/petcarenexus/
├─ config/            FirebaseConfig, CorsConfig, RestClientConfig, SchedulingConfig
├─ security/          SecurityConfig, FirebaseTokenFilter, AuthUser
├─ controller/        ClinicController, TriageController, BookingController, PetController,
│                     AdminController, MeController
├─ service/           ClinicService, TriageService, BookingService, PaymentService, SlotExpiryJob
├─ repository/        ClinicRepository, PetRepository, TimeSlotRepository, AppointmentRepository,
│                     PaymentRepository, TriageSessionRepository, WebhookEventRepository (Firestore)
├─ integration/
│  ├─ maps/           GeocodingClient
│  ├─ paymongo/       PayMongoClient, CheckoutSessionRequest/Response
│  └─ triage/         TriageClient, TriagePromptBuilder
├─ webhook/           PaymongoWebhookController, SignatureVerifier, WebhookService
└─ dto/  domain/  exception/ (GlobalExceptionHandler)
```

#### React (Vite)
```text
src/
├─ pages/        ClinicLocator, Triage, Booking (slot picker + checkout), OwnerDashboard,
│                AdminQueue, AdminClinicSettings, Login, BookingResult
├─ components/   ClinicCard, MapView, TriageBadge, SlotChip, HoldCountdown, PetVaxCodePill, ProtectedRoute
├─ hooks/        useGeolocation, useAuth, useHoldCountdown
├─ services/     api.js (Axios + token interceptor), clinicApi, triageApi, bookingApi, adminApi, firebase.js
├─ context/      AuthContext (user, role, claims)
└─ App.jsx  main.jsx  index.css
```

#### `tailwind.config.js` (Tailwind v3)
```javascript
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: { extend: {
    fontFamily: { sans: ["Inter", "system-ui", "sans-serif"] },
    colors: {
      petcare: { primary: "#164A41", secondary: "#2D7A6E", heading: "#18382E",
                 canvas: "#F7F7F2", card: "#FFFFFF", sage: "#E6EFEA", border: "#E2E1D9" },
      triage: { emergency: { bg: "#FEE2E2", text: "#B91C1C" },
                urgent:    { bg: "#FEF3C7", text: "#B45309" },
                routine:   { bg: "#DCFCE7", text: "#15803D" } },
    } } },
};
```

---

### 4. REST API Contract

All errors share one JSON envelope: `{ "timestamp", "status", "code", "message", "details" }`. The error codes below are stable and map directly to React UI states.

| Endpoint | Method | Auth | Request | Success Response | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/clinics/search?lat&lng&radiusKm=15&openNow&specialty` | `GET` | Public | Query params (`openNow` and `specialty` optional) | `200` `[{clinicId, name, address, latitude, longitude, distanceKm, openNow, operatingHours, fee, specialties[]}]` sorted by distance | `400 INVALID_COORDS` |
| `/api/clinics/{id}/slots?date=` | `GET` | Public | None | `200` `[{slotId, startAt, endAt, status}]` | `404 CLINIC_NOT_FOUND` |
| `/api/triage` | `POST` | `OWNER` | `{petId, symptoms}` | `200` `{triageId, urgency, recommendation, disclaimer}` | `403 NOT_YOUR_PET`, `429 RATE_LIMITED`, `502/504 TRIAGE_UNAVAILABLE` (client timeout $< 60\text{ s}$) |
| `/api/bookings/hold` | `POST` | `OWNER` | `{petId, slotId, reason, triageId?, petvaxShareCode?}` | `201` `{appointmentId, bookingRef, holdExpiresAt, fee}` | `409 SLOT_UNAVAILABLE`, `422 INVALID_SHARE_CODE` (must match `^PV-[A-Z0-9]{4}-[A-Z0-9]{5}$`) |
| `/api/bookings/{id}/checkout` | `POST` | `OWNER` | None | `200` `{checkoutUrl}` | `409 HOLD_EXPIRED`, `502 PAYMENT_PROVIDER_ERROR` |
| `/api/bookings/{id}/status` | `GET` | `OWNER` | None | `200` `{status, paymentStatus, holdExpiresAt}` (React polls on return page) | `404` |
| `/api/bookings/{id}` | `GET` | `OWNER` | None | `200` `{appointmentId, bookingRef, status, reason, createdAt, pet{id,name,species,breed}, clinic{id,name,address,latitude,longitude}, slot{startAt,endAt}, petvaxShareCode?, holdExpiresAt?, payment{status,method,amount,platformFee,receiptNo?,providerPaymentId?,paidAt?}}` | `403 NOT_YOUR_BOOKING`, `404 BOOKING_NOT_FOUND` |
| `/api/bookings/{id}/cancel` | `POST` | `OWNER` | None | `200` `{status, paymentStatus}` | `403 NOT_YOUR_BOOKING`, `404 BOOKING_NOT_FOUND`, `409 INVALID_TRANSITION` (only `PENDING_PAYMENT` and `CONFIRMED` can be cancelled) |
| `/api/webhooks/paymongo` | `POST` | Public + HMAC | Raw JSON body + `Paymongo-Signature` | `200` for processed or duplicate events | `400 INVALID_SIGNATURE` (no data changed) |
| `/api/me/bootstrap`, `/api/pets` | `POST`, `GET`, `PUT`, `DELETE` | `OWNER` | Pet fields: `name`, `species`, `breed`, `birthDate`, `weightKg`, `healthNotes?`, `petvaxShareCode?` | `200` / `201` | `422` validation |
| `/api/me/dashboard` | `GET` | `OWNER` | None | `200` `{appointments[], pets[], triage[], payments[]}` (`appointments` carry `bookingRef`, `payments` carry `receiptNo`) | None |
| `/api/admin/clinic` | `GET`, `PUT` | `CLINIC_ADMIN` | `{name, address, operatingHours, fee, specialties[]?, externalClinicCode?}` | `200` `{..., latitude, longitude}` (re-geocodes on address change) | `422 GEOCODE_FAILED`, `409 CODE_IN_USE` |
| `/api/admin/slots`, `/api/admin/slots/{id}` | `POST`, `PATCH` | `CLINIC_ADMIN` | `{startAt, endAt}` or `{status: BLOCKED/AVAILABLE}` | `200` / `201` | `409 SLOT_BOOKED` |
| `/api/admin/queue?status=` | `GET` | `CLINIC_ADMIN` | None | `200` `[{appointmentId, bookingRef, petName, ownerName, slot, status, paymentStatus, triageUrgency?, petvaxShareCode?}]` | `403` (clinic mismatch) |
| `/api/admin/appointments/{id}/status` | `PATCH` | `CLINIC_ADMIN` | `{status: CHECKED_IN/COMPLETED/CANCELLED}` | `200` `{status, paymentStatus}` | `403` (clinic mismatch), `409 INVALID_TRANSITION` |

#### Endpoint Notes
* The admin queue returns `petvaxShareCode` only for the admin's own clinic. React renders it in a sage pill with a Copy button (`navigator.clipboard`).
* The webhook controller must take the raw body as `@RequestBody String`, not a parsed object. HMAC must be computed over the raw bytes.

#### Cancellation Rules (`POST /api/bookings/{id}/cancel` and Admin `PATCH` with `CANCELLED`)
* **One transaction:** The slot goes to `AVAILABLE` (clearing `heldBy`, `heldUntil`, `appointmentId`), and the appointment goes to `CANCELLED`.
* If the payment was `PAID`, the appointment goes to `REFUND_REVIEW` instead of `CANCELLED`. The payment stays `PAID`, and the refund itself is handled by the clinic outside the app, matching the policy text in Screen 2.9.
* If the owner cancels while checkout is open and PayMongo later reports payment, the webhook sets the payment to `PAID` and the appointment to `REFUND_REVIEW`, and leaves the slot alone.
* Owner cancel is allowed only from `PENDING_PAYMENT` and `CONFIRMED`. The admin `PATCH` accepts `CANCELLED` from `CONFIRMED` and `CHECKED_IN`.

#### Client-Side Behaviour (No Extra Endpoints)
* **Screen 2.1 Typed Location Search:** React geocodes the typed place in the browser with the Google Maps JS Geocoder, then calls `GET /api/clinics/search` with the resulting `lat` and `lng`. "Use my location" feeds the same call from browser geolocation, and the server never receives place text.
* **Screen 2.10 Receipt PDF:** Generated in the browser (e.g., with `jsPDF`) from the payment object returned by `GET /api/bookings/{id}`. There is no receipt endpoint and no stored PDF.

#### Webhook Verification
The signed string is `timestamp + "." + rawBody`; compare to `te` for test mode or `li` for live:

```java
String[] parts = header.split(",");                       // t=...,te=...,li=...
String signed = t + "." + rawBody;
Mac mac = Mac.getInstance("HmacSHA256");
mac.init(new SecretKeySpec(secret.getBytes(UTF_8), "HmacSHA256"));
String expected = HexFormat.of().formatHex(mac.doFinal(signed.getBytes(UTF_8)));
boolean ok = MessageDigest.isEqual(expected.getBytes(UTF_8), provided.getBytes(UTF_8))
          && Math.abs(Instant.now().getEpochSecond() - Long.parseLong(t)) < 300;
```

* Use a separate webhook endpoint and secret for test and live modes. Never confirm a booking from the redirect `success_url`. Subscribe to the checkout-session paid event (`checkout_session.payment.paid`; confirm the exact name in your PayMongo dashboard).
* **Other security points:** Use a referrer-restricted Maps key for the browser (Maps JavaScript API plus Geocoding API, needed for typed location search) and a separate server-only key for geocoding clinic addresses on save, and keep PayMongo and LLM keys server-side. Rate-limit `/api/triage`, and restrict CORS to the React origin.

---

### 5. MVP Build Order

| Sprint | Build | Test Before Moving On |
| :--- | :--- | :--- |
| **0** | Create the new Firebase project (Auth + Firestore, rules deny-all), Spring Boot and Vite apps, CORS, env/secrets | Health endpoint reachable from React |
| **1** | Firebase login in React, Axios interceptor, token filter, `/api/me/bootstrap`, custom claims, `ProtectedRoute` | Invalid token gives `401`, `OWNER` calling `/api/admin/**` gives `403` |
| **2** | Pets CRUD, clinic admin claim + clinic settings, Geocoding on save (`latitude`, `longitude`, `geohash4`) | Seed 3 or 4 real clinics |
| **3** | `GET /api/clinics/search`, `useGeolocation`, Maps JS split-screen locator | Check the $15\text{ km}$ boundary with known coordinates |
| **4** | `TriageClient`, `/api/triage`, result cards, "Find nearest clinic" link | Time-box about $45\text{ s}$; handle LLM failures and invalid output |
| **5** | Slot CRUD, hold transaction, 15-minute countdown UI, expiry job | Fire 20 parallel holds on one slot with a test script. Exactly one succeeds. |
| **6** | PayMongo Checkout Session, return page with polling, webhook endpoint with HMAC and idempotent transaction | Run locally with `ngrok http 8080`; register `https://<id>.ngrok-free.app/api/webhooks/paymongo` in PayMongo test mode; pay with a test card; replay the same event and confirm no double effect; send a tampered body and confirm rejection |
| **7** | Admin queue, copyable `petvaxShareCode`, optional `externalClinicCode`, owner dashboard | Optional fields empty and filled both work |
| **8** | Error states, empty states, responsive polish, deploy (e.g., Cloud Run + Firebase Hosting), switch to a live webhook URL | Full end-to-end run: triage -> book -> pay -> admin sees it |

* **SRS updates this causes:** Swap PostgreSQL/MySQL and JPA `@Version` for Firestore transactions, BCrypt for Firebase Auth, Thymeleaf for React, the SQL Haversine query for geohash cells plus a Java Haversine filter, and note the separate Firebase project under NFR-12.
* **Added by the wireframe review:** `CHECKED_IN` joins the appointment lifecycle; owner cancel satisfies FR-4.7; receipts (FR-5.9) come from `GET /api/bookings/{id}` plus a client-side PDF; `specialties[]`, `bookingRef`, `receiptNo`, `providerPaymentId`, and `platformFee` are new fields; walk-ins stay excluded.
* **Build order impact:** `GET /api/bookings/{id}` lands in Sprint 6 with the return page, and owner cancel, `CHECKED_IN`, and `specialties[]` land in Sprint 7.

---

### 6. UI Alignment Notes

These change wireframe copy and layout only, not the API.

| Screen | Wireframe Shows | Render As |
| :--- | :--- | :--- |
| **2.1 Locator** | Typed place search, "All specialties" filter | Browser geocoding, then the `lat`/`lng` search; the filter uses the optional `specialty` parameter and cards show `specialties[]` |
| **2.4 Dashboard** | "PetVax connected" pill | `"PetVax code added"`, shown when `petvaxShareCode` is non-empty (the code is never verified) |
| **2.5 Operations** | "In care" status | `"Checked in"` (`CHECKED_IN`) |
| **2.5 Operations** | Bookings, Slot manager, Settings | Tab panels on one Operations page. Bookings uses `/api/admin/queue`, Slot manager uses `/api/admin/slots`, and Settings edits the clinic profile including `externalClinicCode` through `/api/admin/clinic` |
| **2.5 Operations** | Walk-in sample row (Oreo, "Now") | Sample only: walk-ins are out of scope, so every row shows its slot time |
| **2.6, 2.7 Pet form** | "Allergies" | Label `"Allergies & health notes"`, stored in `healthNotes` |

---

## Part 2: UI Wireframes (114 Frames: Desktop 1440px & Mobile 390px)

All screens use the palette from the Tailwind config in Part 1: teal top nav (`#164A41`), warm canvas (`#F7F7F2`), sage pills (`#E6EFEA`) for PetVax codes, and the three pastel urgency badges (`EMERGENCY`, `URGENT`, `ROUTINE`).

* **2.1 Clinic locator:** Split view with a place search, Open now and specialty filters, a $15\text{ km}$ radius control, clinic cards with distance and open/closed pills, and a map with seafoam pins. Backed by `GET /api/clinics/search`.
* **2.2 AI tele-triage:** Pet selector, symptom chips, and a chat thread on the left. On the right, the result card shows the `URGENT` badge, a short recommendation, *Find nearest clinic*, and the "not a diagnosis" note, with `EMERGENCY` and `ROUTINE` shown as example outcomes. Backed by `POST /api/triage`.
* **2.3 Slot picker & checkout:** Pet and reason, a date strip, time chips in all four slot states (`Available`, `Held`, `Booked`, `Blocked`), and the optional PetVax Share Code with its format-error state (`Use PV-XXXX-XXXXX`). The sage banner shows the `15:00` hold countdown, and the summary card leads to *Pay with PayMongo*. Backed by `GET /api/clinics/{id}/slots`, `POST /api/bookings/hold`, and `POST /api/bookings/{id}/checkout`.
* **2.4 Owner dashboard:** Summary counts, upcoming appointments with status pills, pet cards (with `"PetVax code added"` pill), recent triage results with urgency badges, and payment history. Backed by `GET /api/me/dashboard`.
* **2.5 Clinic operations (admin):** Today's bookings sorted by urgency, with triage badge, status dropdown (`Confirmed`, `Checked In`, `Completed`), payment status, and a copyable PetVax code pill, plus a selected-booking status picker and a slot manager (`+ Add slots`, toggle `Blocked`). Backed by `GET /api/admin/queue`, `PATCH /api/admin/appointments/{id}/status`, and `/api/admin/slots`.
* **2.6 Add pet:** Modal over the dashboard: name, species, breed, birth date, weight, `"Allergies & health notes"`, and the optional PetVax Share Code. Backed by `POST /api/pets`.
* **2.7 Edit pet:** The same modal prefilled for an existing pet, with *Save changes*. Backed by `PUT /api/pets/{id}`.
* **2.8 Appointment detail:** Modal with status, booking reference (`PCN-YYYY-MMDD-NNN`), clinic, date, time, pet, reason, payment, a *Google Maps Directions* button, the cancellation policy, *View payment receipt*, and *Cancel appointment*.
* **2.9 Cancel appointment:** Confirmation modal that warns the slot will be released, restates the refund policy, requires a policy checkbox (`"I have read and understand the cancellation policy."`), and offers *Yes, cancel appointment* or *Keep appointment*.
* **2.10 Payment receipt:** Modal with the `Paid` badge, receipt number (`RCPT-YYYY-MMDD-NNN`), amount, paid-on date, method, transaction ID, fee breakdown (consultation fee + platform fee), *Download receipt* (client-side PDF), and *Done*.
* **2.11 Log in:** Centered card on the public top nav, with a Pet Owner / Clinic Admin toggle, email and password fields, a Forgot password link, *Log In* and a link to Register. Sign-in uses Firebase Auth; the role comes from the token's custom claim.
* **2.12 Register:** The same card with Full name, email and password (hint: at least 8 characters, with a number), *Create account*, a link back to Log In and a Terms of Service and Privacy Policy notice. Owners call `POST /api/me/bootstrap` after sign-up.
* **2.13 Owner workspace menu:** On desktop, a dropdown from the Owner workspace item over the dashboard: name and email, Owner workspace (checked), User profile, Account settings and Log out. On mobile, a slide-over from the hamburger with a Pet Owner pill, Find a clinic, AI tele-triage, My dashboard, My appointments, My pets, User profile, Account settings, Help & support and Log out.
* **2.14 User profile:** Modal over the dashboard, opened from the owner menu: Pet Owner pill, Full name, Email address, Mobile number and City, with *Cancel* and *Save changes* and a note that contact details are only shared with clinics the owner books.
* **2.15 Emergency triage:** Triage result state for Milo: the symptom message, a red EMERGENCY badge, "Seek emergency care now", *Find Emergency Clinic Now*, *View triage history*, a call-the-clinic tip and the "not a diagnosis" disclaimer. Backed by `POST /api/triage` returning urgency EMERGENCY.
* **2.16 Triage history detail:** Modal over the triage page showing one past check: pet, date and time, urgency badge, reported symptoms, recommended next step and the disclaimer, with *Find Emergency Clinic Now* and *Close*. Shows one `triageSessions` record.
* **2.17 Slot no longer available:** Booking page error state. A red banner says another owner booked the slot, the time chips show it as Booked, and the pay button is disabled ("Select a new slot first") with "No payment has been taken". Maps to `409 SLOT_UNAVAILABLE` from `POST /api/bookings/hold`.
* **2.18 Hold expired:** Booking page after the 15-minute hold runs out. An amber banner reads "15:00 hold expired" and asks the owner to select a new slot; the pay button stays disabled. Maps to `409 HOLD_EXPIRED` from `POST /api/bookings/{id}/checkout` and the EXPIRED status set by the expiry job.
* **2.19 Verifying payment:** Return page after PayMongo Checkout: spinner, "Verifying Payment via Webhook...", a warning to keep the page open and not pay again, and a summary of pet, clinic, time, amount and method. React polls `GET /api/bookings/{id}/status`; the booking is confirmed only after the webhook.
* **2.20 Booking confirmed:** Success page with the Booking Confirmed badge, clinic and address, a pet, date, time and reason card, a receipt line with amount and method, *Google Maps Directions*, *View payment receipt* (opens 2.10) and an email-confirmation note. Backed by `GET /api/bookings/{id}`.
* **2.21 Slot manager (admin):** The Slot manager tab of Clinic operations (2.5): date picker, 30-minute appointments, *+ Add Slots*, a summary strip (8 slots, 4 available, 2 booked, 1 held, 1 blocked) and one card per slot (a grid on desktop, a list with a menu on mobile) showing Available, Held with a countdown, Booked with pet and owner, or Blocked with a note. Booked slots cannot be deleted. Backed by `/api/admin/slots` and `409 SLOT_BOOKED`.
* **2.22 Add Slots:** Modal over the Slot manager: Date, Start time, End time and Appointment interval (30 minutes), a live preview ("6 new slots", existing bookings and blocked times stay unchanged), *Cancel* and *Add 6 slots*. Backed by `POST /api/admin/slots`.
* **2.23 Clinic settings (admin):** The Settings tab of Clinic operations: address with an inline geocoding error and *Retry geocoding*, opening hours Monday to Sunday (Sunday closed), consultation fee, optional External Clinic Code, and a disabled *Save changes* until the address error is fixed. Backed by `GET /api/admin/clinic` and `PUT /api/admin/clinic`, with `422 GEOCODE_FAILED`.
* **2.24 Payments (admin):** A fourth Clinic operations tab beside Bookings, Slot manager and Settings.
  * **Payments list:** Summary cards (total collected, paid bookings, pending or refund review), status filter chips (All, Paid, Pending, Refund Review) and a table of booking ref, pet and owner, amount, method, status, receipt number and a *View* button.
  * **Payment detail:** Modal with the receipt number, status, receipt breakdown (consultation, booking fee, total paid), payment method, PayMongo transaction ID and paid timestamp. A Refund Review payment shows an amber notice that the refund is offline and not automatic, with *Resolve Refund*.
* **2.25 Appointments (admin):** The Appointments nav item: all bookings across dates, with a search box (booking ref, pet or owner), a date range control, and status chips for Pending Payment, Confirmed, Checked In, Completed, Cancelled, Expired and Refund Review. Each row shows booking ref, pet and owner, appointment time, status and payment, with *View* or, for Refund Review, *Resolve Refund*. A banner explains that refunds are handled offline. Backed by `GET /api/admin/queue` with a status filter.
* **2.26 Admin appointment detail:** Modal opened from an appointment row: booking ref, status and time, owner contact, pet details, allergies and health notes, visit reason, the triage result, the PetVax code with a *Copy* button, and payment status with method and receipt. Actions are *Check In*, *Complete* (available after check-in) and *Cancel Booking*. Status changes use `PATCH /api/admin/appointments/{id}/status`.
* **2.27 Cancel booking (admin):** Confirmation modal for an admin cancellation. It shows the booking, a warning that the slot returns to Available immediately, and for a paid booking a red notice that it moves to `REFUND_REVIEW` for an offline refund with no automatic refund. The action cannot be undone: *Keep Booking* or *Confirm Cancellation*.
* **2.28 Clinic Admin onboarding:** Registration and first-run setup for a clinic administrator.
  * **Clinic Admin registration:** The Register card with the Clinic Admin tab selected adds a required Clinic Invite Code field ("use the invite code supplied by PetCare Nexus") beside full name, email and password.
  * **Set Up Your Clinic:** First-run page after the first sign-in: clinic name, street and city address with a live map preview that updates when the address is found, opening hours Monday to Sunday with a Closed toggle per day, consultation fee, optional External Clinic Code, and *Create Clinic Profile*. The details can be changed later in Clinic settings.
* **2.29 Clinic workspace menu and profile:** The clinic counterparts of the owner menu and profile modal (2.13, 2.14).
  * **Clinic workspace menu:** Dropdown (desktop) and slide-over (mobile) with the admin's name, email, a Clinic Admin pill, the assigned clinic, and links to Operations, Appointments, Clinic settings, User profile, Help & support and Log out.
  * **Admin user profile:** Modal with a Clinic Admin pill, editable full name, a read-only email (contact support to change it) and a read-only Assigned Clinic managed by PetCare Nexus, with *Cancel* and *Save Changes*.
* **2.30 Clinic access, slot actions and edge states:** Error and secondary states for the clinic workspace.
  * **403 Access Denied:** Shown when a signed-in user has no permission for the clinic workspace: message, *Back to workspace*, *Help & support* and the signed-in email.
  * **Slot actions:** Dialogs and popovers on the Slot manager: *Block Slot* (optional reason), *Delete Slot?* (unbooked slots only, cannot be undone), *Re-open Slot* for a blocked slot (shows the reason), and the Booked Slot popover with the `SLOT_BOOKED` error, pet and owner and an *Open Appointment* button.
  * **API edge states:** Compact validation and error states. Add Slots: end time not after start, past date, overlap with an existing slot. Clinic settings: settings saved with a located pin, unsaved changes (Discard or Save), and `CODE_IN_USE`. Bookings: empty day with an Open Slot manager button, loading skeleton, and `INVALID_TRANSITION` with Refresh bookings.
* **2.31 Forgot password:** Reset card with an email field, *Send Reset Link*, a confirmation ("if an account exists for this email, you'll receive instructions shortly") and a Back to Log In button. It is the destination of the Forgot password link on Log in (2.11).
* **2.32 My appointments (owner):** Owner appointment history with an Upcoming and a Past & Cancelled tab.
  * **Upcoming:** Cards with date, pet and service, clinic, time, price and a status chip (Confirmed, Pending Payment, Checked In). Actions are *View Details* with Download Receipt for paid visits or *Continue to Payment* while the 15-minute hold is running.
  * **Past & Cancelled:** Completed, Cancelled, Expired and Refund Review visits, each with a payment note, *View Details*, Download Receipt where a payment was received, and *Book Again*.
* **2.33 My pets (owner):** The pet list and its dialogs, reached from My pets in the owner menu.
  * **My Pets:** Cards for each pet with breed, age, weight, a PetVax code added chip, and *View*, *Edit* and *Delete*; *+ Add a Pet* at the top.
  * **View Pet Profile:** Modal with a health summary, allergies and health notes, the PetVax code with a Copy code button, recent triage checks with urgency, and an *Edit Pet* button.
  * **Add Pet validation:** Add a pet form with every required field in error (name, species, breed, birth date, weight above 0) and "Use PV-XXXX-XXXXX" on a malformed PetVax Share Code.
  * **Delete Pet:** Confirmation modal: removing the pet cannot be undone, but past appointments, receipts and clinic records are kept.
* **2.34 Account settings and help (owner):** Two pages linked from the owner menu.
  * **Account Settings:** Password and security (send a one-time reset link), appointment reminders with Email and SMS toggles (booking and payment updates are sent separately), and a Delete Account section noting that past appointments and payment records may be retained.
  * **Help & Support:** FAQ search and accordion (slot hold, PayMongo, PetVax code, cancellations and refunds), a few things to know, a *Contact Support* button and a note that support cannot provide emergency care.
* **2.35 AI tele-triage states:** Remaining states of the triage flow, beside the Emergency result (2.15) and the history detail (2.16).
  * **Triage states:** The analyzing state (spinner, input disabled), the Routine and Urgent result cards with *Find nearest clinic*, and the service alerts `TRIAGE_UNAVAILABLE` and `RATE_LIMITED` (wait 60 seconds).
  * **Triage history list:** All checks across pets, newest first, with pet, symptom, date and time, urgency badge and *View Details* (opens 2.16).
* **2.36 Clinic locator states:** Remaining states of the locator, beside the first view (2.1).
  * **Locator states:** Location permission denied (search by city within 15 km), no clinics within 15 km with Search another city, and `GEOCODE_FAILED` with Try location search again.
  * **Selected clinic:** Map pin selected with a detail panel: distance, open now with today's hours, address, specialties, consultation fee, *Get Directions* and *Select Time Slot*.
* **2.37 Payment outcomes and cancellations:** Owner-facing results after PayMongo and after a cancellation, beside Verifying payment (2.19) and Booking confirmed (2.20).
  * **Payment return states:** Failed or cancelled checkout (the original hold stays active with its countdown, *Retry PayMongo Checkout*), confirmation pending (do not pay again, check My Appointments), and the owner Refund Review message when the slot expired before payment was verified.
  * **Cancelled, paid:** Cancellation result for a paid booking: marked for Refund Review, the amount received, and a note that Refund Review is not a completed refund. Actions are Contact clinic and Back to My Appointments.
  * **Cancelled, unpaid:** Cancellation result for an unpaid booking: the slot is released and no payment or refund is involved.
* **2.38 System and legal pages:** Global error and legal pages shared by both roles.
  * **401 Session Expired:** Prompts a new sign-in and returns the user to their workspace afterwards.
  * **404 Not Found:** Back to dashboard and Find a clinic.
  * **500 Generic Error:** Retry and Help & Support, with a reminder to check My Appointments before paying again if no confirmation arrived.
  * **Offline:** Amber offline banner and a page explaining that new searches, triage checks and payments are unavailable; Try again and Back to home.
  * **Privacy Policy:** Six-section reader page with a table of contents, marked "Draft for legal review, not published".
  * **Terms of Service:** Six-section reader page (triage is guidance, appointment holds, PayMongo, cancellations and Refund Review), also marked as a draft.

---

## Wireframe-to-API Reconciliation Log (Resolved)

| Screen | What the Wireframe Shows | What Part 1 Lacked | Resolution in Part 1 |
| :--- | :--- | :--- | :--- |
| **2.1 Locator** | A typed place ("Diliman, Quezon City") and an "All specialties" filter | The API took only `lat`/`lng`; clinics had no specialties | React geocodes the typed place with the Google Maps JS Geocoder, then calls the search with `lat`/`lng`. `clinics.specialties[]` is added, with an optional `specialty` search parameter (Sections 2, 4, 6) |
| **2.4 Dashboard** | A "PetVax connected" pill | The SRS says codes are never verified | Renders as `"PetVax code added"` when `petvaxShareCode` is non-empty (Section 6) |
| **2.5 Operations** | Statuses Confirmed, Checked In, Completed, an "In care" label, and a Walk-in slot | Statuses stopped at `CONFIRMED`/`COMPLETED`; the SRS has no walk-ins | `CHECKED_IN` is added to the lifecycle and to the admin `PATCH`, and "In care" renders as `"Checked in"`. Walk-ins are out of scope: every booking requires a `slotId` |
| **2.6, 2.7 Pet form** | An Allergies field | `healthNotes` only | `healthNotes` is kept and labelled `"Allergies & health notes"`; no separate allergies field |
| **2.8 Detail** | A booking reference (`PCN-2026-1207-014`) | No such field, and no owner `GET /api/bookings/{id}` | `appointments.bookingRef` (`PCN-YYYY-MMDD-NNN`, per-day counters) and `GET /api/bookings/{id}` |
| **2.9 Cancel** | An owner-initiated cancel | Only the admin could cancel | `POST /api/bookings/{id}/cancel` releases the slot and sets `CANCELLED`; a paid booking becomes `REFUND_REVIEW` with `payments.status` staying `PAID`, and a late webhook after cancellation leaves the slot untouched |
| **2.10 Receipt** | Receipt number, transaction ID, platform fee, and a PDF download | `payments` had none of these | `payments.receiptNo` (`RCPT-YYYY-MMDD-NNN`, per-day counters), `providerPaymentId`, and `platformFee`; the PDF is generated in the browser from `GET /api/bookings/{id}` |
| **2.1, 2.3, 2.8** | Clinic address "18 Malingap St" in two frames and "18 Maligaya St" in the appointment detail | n/a | No spec change. The frame text still needs one spelling in the design file |