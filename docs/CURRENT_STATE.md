# PetCare Nexus — Current Codebase State

> **Purpose:** Living snapshot of what actually exists on disk right now.
> **Locked Target Spec:** `docs/ARCHITECTURE.md` (v4 image-free Markdown spec; source `.docx`: `PetCare Nexus System Architecture & UI Wireframes_v4.docx`).
> **Rule:** Update this file at the end of every sprint before starting a new AI session.

---

## 1. Sprint Progress
- [x] **Sprint 0:** Repo structure, Firebase project (`petcare-nexus-81cc4`), Spring Boot 4.2 + React/Vite 8 scaffold, Tailwind v3.4 theme, and `GET /api/health` verified across `5173 -> 8080`.
- [x] **Sprint 1:** Firebase Admin SDK with `GzipTolerantHttpTransport`, `FirebaseTokenFilter`, `SecurityConfig` RBAC (`OWNER` vs `CLINIC_ADMIN`), uniform `ApiError` handling, transactional `POST /api/me/bootstrap` (`firstName`, `lastName`, `fullName`), React `AuthContext` (manual login required after registration), Axios Bearer token interceptor, `Login.jsx`, and `ProtectedRoute.jsx`.
- [x] **Sprint 2:** Pets CRUD (`/api/pets`, `MyPets.jsx`, clickable pet cards + modals), Clinic Admin invite pre-validation & one-time claim (`/api/admin/clinic/validate-invite`, `/api/admin/clinic/claim`), Clinic Admin onboarding & settings (`/api/admin/clinic`, `/api/admin/clinic/geocode`, `AdminClinicSetup.jsx`, `AdminClinicSettings.jsx`), and server geocoding (`geohash`, `geohash4`) with Google Maps + OpenStreetMap Nominatim fallback.
- [x] **Sprint 3:** Public clinic search (`GET /api/clinics/search` with 9-cell `geohash4` + Haversine distance + `Asia/Manila` `isOpenNow`), public geocode (`GET /api/clinics/geocode`), `useGeolocation`, and container-aligned split-screen Leaflet Clinic Locator (`/clinics`).
- [x] **Sprint 4:** AI tele-triage (`POST /api/triage`, `GET /api/triage/history`), Gemini 2.5 Flash client with deterministic clinical keyword fallback (`TriageAiClient`, `TriageRuleClassifier`), `TeleTriage.jsx`, urgency-coded `TriageResultCard`, `TriageDetailModal`, live dashboard triage history, `/clinics?urgency=...&q=...` deep-linking, and clean auth/guest navbar scoping.
- [x] **Sprint 5:** Time slots CRUD (`/api/admin/slots`, `AdminSlots.jsx`), public clinic slots (`GET /api/clinics/{clinicId}/slots`), 15-minute atomic Firestore hold transactions (`/api/bookings/hold`, `GET /api/bookings/{bookingId}`, `POST /api/bookings/{bookingId}/release`), live `MM:SS` countdown UI (`BookAppointment.jsx`, `HoldCountdownBanner.jsx`), `@Scheduled` expiry cleanup (`SlotHoldExpiryScheduler`), and canonical clinic specialty tag selector with duplicate/synonym prevention (`SpecialtySelector.jsx`).
- [ ] **Sprint 6 (Next):** PayMongo Checkout Session, return page polling, HMAC webhook (`POST /api/webhooks/paymongo`).
- [ ] **Sprint 7:** Admin operations queue, copyable `petvaxShareCode`, owner dashboard, cancel flow, client-side PDF receipt.
- [ ] **Sprint 8:** Smart auto-hide navbar, responsive/error polish, and deployment (Cloud Run + Firebase Hosting).

---

## 2. Repository & Infrastructure Reality
- **Monorepo Root:** `petcare-nexus/` (`https://github.com/LinCl1cK/PetCare-Nexus`)
  - **Branches:** `main` (stable releases via PR), `develop` (integration branch), `feature/*` & `docs/*` branches merged via PR into `develop`.
  - `backend/` — Spring Boot REST API
  - `frontend/` — React + Vite SPA
  - `docs/` — `ARCHITECTURE.md` (v4), `CURRENT_STATE.md`, `PetCareNexus-Autentico-LinmarrLorenz-3B-PD2.pdf`, and `PetCareNexus-Autentico-LinmarrLorenz-3B-Progress.pdf`
  - `README.md` — Setup and execution instructions
  - `.gitignore` — Excludes `*service-account*.json`, `.env*`, `*.local`, `application-local.properties`, `backend/target/`, `frontend/node_modules/`, `frontend/dist/`.
- **Firebase Project (`petcare-nexus-81cc4`):**
  - Isolated from PetVax Tracker.
  - **Auth:** Email/Password and Google Sign-In enabled.
  - **Firestore:** Region `asia-southeast1` (Singapore), Production mode, client rules locked (`allow read, write: if false;`).
  - **Collections Active:** `users/{uid}`, `pets/{petId}`, `clinics/{clinicId}`, `clinicInvites/{UPPERCASE_CODE}`, `triageSessions/{sessionId}`, `timeSlots/{slotId}`, `bookings/{bookingId}`.
  - **Admin Credentials:** `backend/src/main/resources/firebase-service-account.json` (local only, gitignored).

---

## 3. Backend Inventory (`petcare-nexus/backend`)
- **Stack:** Java `21`, Spring Boot `4.2.0`, Maven (`pom.xml`), base package `com.petcarenexus` (compiled & verified via `mvnw.cmd clean test-compile`).
- **Dependencies:** `spring-boot-starter-web`, `spring-boot-starter-security`, `spring-boot-starter-validation`, `lombok`, `com.google.firebase:firebase-admin:9.4.3`, `ch.hsr:geohash:1.4.0` (no JPA/SQL).
- **Packages under `src/main/java/com/petcarenexus/`:**
  `config`, `security`, `controller`, `service`, `repository`, `integration/maps`, `integration/paymongo`, `integration/triage`, `webhook`, `dto`, `domain`, `exception`
- **Implemented Files & Invariants:**
  - `BackendApplication.java` — Main entry point annotated with `@EnableScheduling`.
  - `config/CorsConfig.java` & `config/RestClientConfig.java` — CORS for `http://localhost:5173` on `/api/**` and Spring `RestClient` bean.
  - `config/FirebaseConfig.java` & `config/GzipTolerantHttpTransport.java` — Initializes `FirebaseApp` once (`petcare-nexus-81cc4`), strips false `gzip` headers when GZIP magic bytes (`0x1f 0x8b`) are absent during Google certificate fetches, and exposes `FirebaseAuth` and `Firestore` beans.
  - `security/AuthUser.java` & `security/FirebaseTokenFilter.java` — Verifies Bearer ID tokens (`FirebaseAuth.verifyIdToken`); tokens without a `role` custom claim remain authenticated to reach `/api/me/bootstrap` while holding zero `OWNER` or `CLINIC_ADMIN` authorities.
  - `security/SecurityConfig.java` — Stateless sessions, CSRF disabled, CORS enabled; `permitAll` on `GET /api/health`, `GET /api/clinics/search`, `GET /api/clinics/geocode`, `GET /api/clinics/*/slots`, `POST /api/webhooks/paymongo`, and `POST /api/admin/clinic/validate-invite`; `.authenticated()` on `POST /api/me/bootstrap` and `POST /api/admin/clinic/claim`; `hasRole("CLINIC_ADMIN")` on `/api/admin/**` (including `/api/admin/slots/**`); `hasRole("OWNER")` on remaining `/api/**` (including `/api/pets/**`, `/api/triage/**`, and `/api/bookings/**`); JSON `ApiError` responses on 401/403.
  - `dto/BootstrapRequest.java`, `dto/BootstrapResponse.java`, `repository/UserRepository.java`, `service/MeService.java`, `controller/MeController.java` — `POST /api/me/bootstrap` runs inside a Firestore transaction (`runTransaction`), persists `firstName`, `lastName`, `fullName`, `email`, `role`, and `clinicId` without overwriting existing `CLINIC_ADMIN` records, and syncs Firebase custom claims.
  - `dto/*Pet*`, `repository/PetRepository.java`, `service/PetService.java`, `controller/PetController.java` — `GET /api/pets`, `POST /api/pets`, `PATCH /api/pets/{petId}`, `DELETE /api/pets/{petId}` scoped strictly to `authUser.uid()` with `^PV-[A-Z0-9]{4}-[A-Z0-9]{5}$` validation (`404 PET_NOT_FOUND`, `403 NOT_YOUR_PET`, `422 VALIDATION_ERROR`).
  - `integration/maps/GeocodingClient.java` — Geocodes addresses using Google Maps Geocoding API when `GOOGLE_MAPS_SERVER_API_KEY` is configured and valid, falling back automatically to OpenStreetMap Nominatim (`User-Agent: PetCareNexus/1.0`) when Google is unconfigured or returns `REQUEST_DENIED`.
  - `dto/*Clinic*`, `dto/ClaimAdmin*`, `repository/ClinicRepository.java`, `service/ClinicService.java`, `controller/AdminClinicController.java`, `controller/AdminController.java` — `GET /api/admin/ping`, `POST /api/admin/clinic/validate-invite`, `POST /api/admin/clinic/claim` (transactional `clinicInvites/{UPPERCASE_CODE}` redemption), `GET /api/admin/clinic/geocode`, `GET /api/admin/clinic`, `POST /api/admin/clinic` (computes `lat`, `lng`, `geohash`, `geohash4`, links `users/{uid}.clinicId`, sets custom claims, normalizes and deduplicates up to 5 canonical specialties), and `PATCH /api/admin/clinic`.
  - `dto/ClinicSearchItemDto.java`, `dto/PublicGeocodeResponse.java`, `service/ClinicSearchService.java`, `controller/ClinicController.java` — Public `GET /api/clinics/search` (9-cell `geohash4` `whereIn` query in `ClinicRepository.findByGeohash4In`, Java `isActive` filter, Haversine distance filter & sort, `Asia/Manila` `isOpenNow` with overnight wrap, `q` & `openNow` filters), `GET /api/clinics/geocode` (reusing `GeocodingClient`), and `GET /api/clinics/{clinicId}/slots`.
  - `integration/triage/TriageAiClient.java`, `integration/triage/TriageRuleClassifier.java`, `integration/triage/TriageAssessment.java`, `dto/TriageRequest.java`, `dto/TriageResponse.java`, `repository/TriageRepository.java`, `service/TriageService.java`, `controller/TriageController.java` — `POST /api/triage` (`201 Created`, validates `petId` ownership via `PetRepository` or requires `species`, calls Gemini 2.5 Flash when `GEMINI_API_KEY` is set with automatic deterministic clinical fallback, persists to `triageSessions/{sessionId}`) and `GET /api/triage/history` (single-field `whereEqualTo("ownerId", ownerId)` with Java descending `createdAt` sort).
  - `domain/SlotStatus.java`, `domain/BookingStatus.java`, `domain/PaymentStatus.java`, `dto/TimeSlotDto.java`, `dto/CreateSlotsRequest.java`, `dto/HoldBookingRequest.java`, `dto/BookingDto.java`, `repository/TimeSlotRepository.java`, `repository/BookingRepository.java`, `service/ManilaTime.java`, `service/SlotService.java`, `service/BookingService.java`, `service/SlotHoldExpiryScheduler.java`, `controller/AdminSlotController.java`, `controller/BookingController.java` — Single/batch slot creation (`409 SLOT_OVERLAP`, `422` past date/time check), unbooked slot deletion (`409 SLOT_NOT_AVAILABLE` when actively held/booked), public available future slot lookup, transactional 15-minute `POST /api/bookings/hold` (`409 SLOT_UNAVAILABLE` concurrency guard), `GET /api/bookings/{bookingId}`, transactional `POST /api/bookings/{bookingId}/release`, and `@Scheduled(fixedRate = 60000)` `SlotHoldExpiryScheduler` expiring stale `HELD` bookings and releasing `timeSlots/{slotId}`.
  - `exception/ApiError.java`, `exception/ApiException.java`, `exception/GlobalExceptionHandler.java` — Uniform `{ timestamp, status, code, message, details }` JSON errors (`400 INVALID_COORDS`, `409` conflict codes, `422 VALIDATION_ERROR`).

---

## 4. Frontend Inventory (`petcare-nexus/frontend`)
- **Stack:** React + Vite `8.4.0` (ESLint), Tailwind CSS `v3.4.19` (`postcss`, `autoprefixer`, route code-splitting via `React.lazy()`).
- **Packages Installed:** `react-router-dom`, `axios`, `firebase`, `lucide-react`, `leaflet`.
- **Folders under `src/`:** `pages`, `components`, `components/pets`, `components/clinic`, `components/triage`, `components/booking`, `hooks`, `services`, `context`.
- **Implemented Files & Invariants:**
  - `.env.local` — Defines `VITE_API_BASE_URL=http://localhost:8080` and `VITE_FIREBASE_*` config keys.
  - `tailwind.config.js` & `src/index.css` — `Inter` sans font + `petcare` (`primary: #164A41`, `secondary: #2D7A6E`, `heading: #18382E`, `canvas: #F7F7F2`, `card: #FFFFFF`, `sage: #E6EFEA`, `border: #E2E1D9`) and `triage` (`emergency`, `urgent`, `routine`) tokens.
  - `src/services/firebase.js` — Initializes Firebase app and exports `app`, `auth`, and `googleProvider`.
  - `src/services/api.js`, `src/services/meApi.js`, `src/services/petApi.js`, `src/services/adminClinicApi.js`, `src/services/clinicApi.js`, `src/services/triageApi.js`, `src/services/slotApi.js`, `src/services/bookingApi.js` — Axios instance awaiting `auth.authStateReady()` and injecting a fresh Bearer `<idToken>` per request, attaching normalized `error.apiError`.
  - `src/context/AuthContext.jsx`, `src/hooks/useAuth.js`, `src/hooks/useGeolocation.js` — Auth lifecycle (manual login required after email registration) and browser geolocation wrapper (`idle | loading | granted | denied | unsupported | error`).
  - `src/components/Navbar.jsx` & `src/components/ProtectedRoute.jsx` — Clean auth-only header on `/login` (brand logo + Log in / Register only), public `/clinics` link for logged-out guests on non-auth pages, full `OWNER` navigation (`Find a clinic`, `AI tele-triage`, `My dashboard`, `My pets`), `CLINIC_ADMIN` workspace navigation (`Time slots`, `Clinic setup` / `Clinic settings`), and `403 Access Denied` screen preserving return `pathname` + `search` across login.
  - `src/pages/Login.jsx` — Dynamic Log In screen (no role tabs on Log In, email prefill after registration, Forgot password) and Register screen (`First name`, `Last name`, `Email`, `Password` [8+ chars, uppercase, lowercase, number], `Confirm password`, and `Pet Owner` / `Clinic Admin` invite-code toggle).
  - `src/pages/Dashboard.jsx`, `src/pages/MyPets.jsx` & `src/components/pets/*` (`PetFormModal`, `PetProfileModal`, `DeletePetModal`) — Live Firestore pets list, clickable pet cards opening `PetProfileModal` (with copyable PetVax share code), inline add/edit/delete flows, `+ Book a visit` linking to `/clinics`, live `Recent triage results` (`getTriageHistory(3)`) with `Start triage` -> `/triage`, and collapsible Sprint 1 RBAC verification panel.
  - `src/pages/AdminClinicSetup.jsx`, `src/pages/AdminClinicSettings.jsx` & `src/components/clinic/SpecialtySelector.jsx` — First-run clinic setup and ongoing clinic settings with address locate preview, 7-day opening hours editor, consultation fee, `SpecialtySelector` (12 pre-made canonical chips + custom tag input with synonym/root similarity blocking up to 5 tags), and `externalClinicCode`.
  - `src/pages/ClinicLocator.jsx` & `src/components/clinic/*` (`MapView.jsx`, `ClinicCard.jsx`, `clinicUtils.js`) — Container-aligned split-screen Leaflet Clinic Locator with manual city/barangay geocode search, GPS toggle, keyword/open-now/radius filters, mobile `List | Map` toggle, denied/geocode-failed/empty states, `?urgency=...&q=...` triage deep-link prefill + dismissible banner, and Selected Clinic drawer (`Get Directions` + `Select Time Slot` -> `/book/:clinicId`).
  - `src/pages/TeleTriage.jsx` & `src/components/triage/*` (`TriageResultCard.jsx`, `TriageDetailModal.jsx`, `triageUtils.js`) — AI symptom tele-triage intake (saved pet selector + unlisted species option, quick-fill chips, `10–1500` character counter, duration pills), urgency-coded result card with `/clinics?urgency=...&q=...` deep-link, and recent triage history list with detail modal.
  - `src/pages/AdminSlots.jsx`, `src/pages/BookAppointment.jsx` & `src/components/booking/*` (`AddSlotsModal.jsx`, `HoldCountdownBanner.jsx`, `Modal.jsx`, `bookingUtils.js`) — Clinic Admin daily slot manager (single & batch slot creation, overlap/validation feedback, status badges, unbooked deletion, Clinic Operations sub-tabs) and 2-step Owner slot booking & 15-minute atomic hold page (`?bookingId=` refresh restoration, live `MM:SS` countdown, Sprint 6 payment stub, early release, and expired/conflict recovery).
  - `src/App.jsx` & `src/main.jsx` — Route-level `React.lazy()` + `<Suspense>` routing for `/clinics` (public), `/login`, `/dashboard`, `/pets`, `/triage`, `/book/:clinicId` (`OWNER`), `/admin/clinic/setup`, `/admin/clinic/settings`, `/admin/slots`, and `/admin/verify` (`CLINIC_ADMIN`).