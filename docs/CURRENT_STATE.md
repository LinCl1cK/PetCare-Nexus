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
- [x] **Sprint 6:** Maya Checkout Sandbox session creation (`POST /api/bookings/{bookingId}/checkout`, `MayaCheckoutClient`), return-page verification polling (`POST /api/bookings/{bookingId}/verify-payment`, `BookingReturn.jsx`), server-to-server verified webhook (`POST /api/webhooks/maya`, `MayaWebhookController`, `PaymentConfirmationService`), and idempotent `CONFIRMED` / `PAID` / `BOOKED` Firestore transitions.
- [x] **Sprint 7:** Clinic Admin operations queue & payment ledger (`GET /api/admin/bookings`, `POST /api/admin/bookings/{bookingId}/complete`, `POST /api/admin/bookings/{bookingId}/cancel`, `AdminAppointments.jsx`), one-click copyable `petvaxShareCode`, Pet Owner appointments & live dashboard preview (`GET /api/bookings`, `MyAppointments.jsx`, `Dashboard.jsx`), transactional cancellation with `REFUNDED` status & future slot release (`POST /api/bookings/{bookingId}/cancel`), and client-side PDF receipt (`receiptPdf.js` with `jspdf`).
- [x] **Sprint 8:** Scroll auto-hide navbar, deduplicated Clinic Admin single-level headers & unified workspace dropdowns, global `Footer.jsx`, resilience views (`ErrorBoundary.jsx`, `OfflineBanner.jsx`, `SessionExpired.jsx`, `NotFound.jsx`), supporting pages (`AccountSettings.jsx`, `HelpSupport.jsx`, `LegalPrivacy.jsx`, `LegalTerms.jsx`), `375px` mobile responsiveness polish, Cloud Run + Firebase Hosting deployment configs (`Dockerfile`, `.dockerignore`, `firebase.json`, `.firebaserc`, `.env.production.example`), and updated `README.md`.

---

## 2. Repository & Infrastructure Reality
- **Monorepo Root:** `petcare-nexus/` (`https://github.com/LinCl1cK/PetCare-Nexus`)
  - **Branches:** `main` (stable releases via PR), `develop` (integration branch), `feature/*` & `docs/*` branches merged via PR into `develop`.
  - `backend/` — Spring Boot REST API + multi-stage Cloud Run `Dockerfile` & `.dockerignore`
  - `frontend/` — React + Vite SPA + Firebase Hosting `firebase.json`, `.firebaserc`, `.env.production.example`
  - `docs/` — `ARCHITECTURE.md` (v4), `CURRENT_STATE.md`, `PetCareNexus-Autentico-LinmarrLorenz-3B-PD2.pdf`, and `PetCareNexus-Autentico-LinmarrLorenz-3B-Progress.pdf`
  - `README.md` — Local setup, environment variable tables, and Cloud Run + Firebase Hosting deployment guide
  - `.gitignore` — Excludes `*service-account*.json`, `.env*`, `*.local`, `application-local.properties`, `backend/target/`, `frontend/node_modules/`, `frontend/dist/`.
- **Firebase Project (`petcare-nexus-81cc4`):**
  - Isolated from PetVax Tracker.
  - **Auth:** Email/Password and Google Sign-In enabled.
  - **Firestore:** Region `asia-southeast1` (Singapore), Production mode, client rules locked (`allow read, write: if false;`).
  - **Collections Active:** `users/{uid}`, `pets/{petId}`, `clinics/{clinicId}`, `clinicInvites/{UPPERCASE_CODE}`, `triageSessions/{sessionId}`, `timeSlots/{slotId}`, `bookings/{bookingId}`.
  - **Local Credentials & Config (gitignored):** `backend/src/main/resources/firebase-service-account.json`, `backend/src/main/resources/application-local.properties`, and `frontend/.env.local`.

---

## 3. Backend Inventory (`petcare-nexus/backend`)
- **Stack:** Java `21`, Spring Boot `4.2.0`, Maven (`pom.xml`), base package `com.petcarenexus` (verified via `mvnw.cmd clean package -DskipTests`).
- **Deployment:** Multi-stage `Dockerfile` (`maven:3.9-eclipse-temurin-21` -> `eclipse-temurin:21-jre-alpine`, non-root user, `-Dserver.port=${PORT:-8080}`) and `.dockerignore` excluding local secrets and build artifacts.
- **Dependencies:** `spring-boot-starter-web`, `spring-boot-starter-security`, `spring-boot-starter-validation`, `lombok`, `com.google.firebase:firebase-admin:9.4.3`, `ch.hsr:geohash:1.4.0` (no JPA/SQL).
- **Packages under `src/main/java/com/petcarenexus/`:**
  `config`, `security`, `controller`, `service`, `repository`, `integration/maps`, `integration/maya`, `integration/paymongo`, `integration/triage`, `webhook`, `dto`, `domain`, `exception`
- **Implemented Files & Invariants:**
  - `BackendApplication.java` — Main entry point annotated with `@EnableScheduling`.
  - `src/main/resources/application.properties` — Imports `optional:classpath:application-local.properties`, binds `server.port=${PORT:8080}` and `app.frontend-base-url=${FRONTEND_BASE_URL:http://localhost:5173}`, with zero hardcoded API keys.
  - `config/CorsConfig.java` & `config/RestClientConfig.java` — Reads comma-separated `CORS_ALLOWED_ORIGINS` (defaulting to `http://localhost:5173`), trims and strips trailing slashes, and configures CORS on `/api/**`.
  - `config/FirebaseConfig.java` & `config/GzipTolerantHttpTransport.java` — Resolves credentials from `GOOGLE_APPLICATION_CREDENTIALS`, classpath `firebase-service-account.json`, or `GoogleCredentials.getApplicationDefault()` (Cloud Run runtime IAM), strips false `gzip` headers when GZIP magic bytes (`0x1f 0x8b`) are absent, and exposes `FirebaseAuth` and `Firestore` beans.
  - `security/AuthUser.java` & `security/FirebaseTokenFilter.java` — Verifies Bearer ID tokens (`FirebaseAuth.verifyIdToken`); tokens without a `role` custom claim remain authenticated to reach `/api/me/bootstrap` while holding zero `OWNER` or `CLINIC_ADMIN` authorities.
  - `security/SecurityConfig.java` — Stateless sessions, CSRF disabled, CORS enabled; `permitAll` on `GET /api/health`, `GET /api/clinics/search`, `GET /api/clinics/geocode`, `GET /api/clinics/*/slots`, `POST /api/webhooks/maya`, `POST /api/webhooks/paymongo`, and `POST /api/admin/clinic/validate-invite`; `.authenticated()` on `POST /api/me/bootstrap` and `POST /api/admin/clinic/claim`; `hasRole("CLINIC_ADMIN")` on `/api/admin/**`; `hasRole("OWNER")` on remaining `/api/**`; JSON `ApiError` responses on 401/403.
  - `dto/BootstrapRequest.java`, `dto/BootstrapResponse.java`, `repository/UserRepository.java`, `service/MeService.java`, `controller/MeController.java` — Transactional `POST /api/me/bootstrap` persisting `firstName`, `lastName`, `fullName`, `email`, `role`, and `clinicId` without overwriting existing `CLINIC_ADMIN` records, syncing Firebase custom claims.
  - `dto/*Pet*`, `repository/PetRepository.java`, `service/PetService.java`, `controller/PetController.java` — `GET /api/pets`, `POST /api/pets`, `PATCH /api/pets/{petId}`, `DELETE /api/pets/{petId}` scoped strictly to `authUser.uid()` with `^PV-[A-Z0-9]{4}-[A-Z0-9]{5}$` validation.
  - `integration/maps/GeocodingClient.java` — Geocodes addresses using Google Maps Geocoding API when `GOOGLE_MAPS_SERVER_API_KEY` is configured and valid, falling back automatically to OpenStreetMap Nominatim (`User-Agent: PetCareNexus/1.0`).
  - `dto/*Clinic*`, `dto/ClaimAdmin*`, `repository/ClinicRepository.java`, `service/ClinicService.java`, `controller/AdminClinicController.java`, `controller/AdminController.java` — `GET /api/admin/ping`, `POST /api/admin/clinic/validate-invite`, `POST /api/admin/clinic/claim`, `GET /api/admin/clinic/geocode`, `GET /api/admin/clinic`, `POST /api/admin/clinic`, and `PATCH /api/admin/clinic`.
  - `dto/ClinicSearchItemDto.java`, `dto/PublicGeocodeResponse.java`, `service/ClinicSearchService.java`, `controller/ClinicController.java` — Public `GET /api/clinics/search` (9-cell `geohash4` `whereIn`, Haversine distance, `Asia/Manila` `isOpenNow`), `GET /api/clinics/geocode`, and `GET /api/clinics/{clinicId}/slots`.
  - `integration/triage/*`, `dto/Triage*`, `repository/TriageRepository.java`, `service/TriageService.java`, `controller/TriageController.java` — `POST /api/triage` (`201 Created`, Gemini 2.5 Flash + deterministic clinical keyword fallback) and `GET /api/triage/history`.
  - `domain/*`, `dto/*Slot*`, `dto/*Booking*`, `repository/TimeSlotRepository.java`, `repository/BookingRepository.java`, `service/ManilaTime.java`, `service/SlotService.java`, `service/BookingService.java`, `service/AdminBookingService.java`, `service/SlotHoldExpiryScheduler.java`, `controller/AdminSlotController.java`, `controller/BookingController.java`, `controller/AdminBookingController.java` — Single/batch slot creation (`409 SLOT_OVERLAP`), unbooked slot deletion, transactional 15-minute `POST /api/bookings/hold`, owner & admin booking queues, transactional cancellation with `REFUNDED` status & future slot release, and `@Scheduled(fixedRate = 60000)` `SlotHoldExpiryScheduler`.
  - `integration/maya/MayaCheckoutClient.java`, `service/PaymentConfirmationService.java`, `webhook/MayaWebhookController.java` — Maya Checkout Sandbox session creation, server-to-server verification, and idempotent `CONFIRMED` / `PAID` / `BOOKED` Firestore transitions.
  - `exception/ApiError.java`, `exception/ApiException.java`, `exception/GlobalExceptionHandler.java` — Uniform `{ timestamp, status, code, message, details }` JSON errors.

---

## 4. Frontend Inventory (`petcare-nexus/frontend`)
- **Stack:** React `19` + Vite `8.4.0` (ESLint), Tailwind CSS `v3.4.19` (`postcss`, `autoprefixer`, route code-splitting via `React.lazy()`).
- **Deployment:** `.firebaserc` (`petcare-nexus-81cc4`), `firebase.json` (Vite SPA rewrite `** -> /index.html`, immutable `/assets/**` cache headers), and `.env.production.example`.
- **Packages Installed:** `react-router-dom`, `axios`, `firebase`, `lucide-react`, `leaflet`, `jspdf`.
- **Folders under `src/`:** `pages`, `components`, `components/pets`, `components/clinic`, `components/triage`, `components/booking`, `hooks`, `services`, `context`, `utils`.
- **Implemented Files & Invariants:**
  - `.env.local` — Defines `VITE_API_BASE_URL=http://localhost:8080` and `VITE_FIREBASE_*` config keys.
  - `tailwind.config.js` & `src/index.css` — `Inter` sans font + `petcare` (`primary: #164A41`, `secondary: #2D7A6E`, `heading: #18382E`, `canvas: #F7F7F2`, `card: #FFFFFF`, `sage: #E6EFEA`, `border: #E2E1D9`) and `triage` (`emergency`, `urgent`, `routine`) tokens.
  - `src/services/firebase.js`, `src/services/api.js`, `src/services/meApi.js`, `src/services/petApi.js`, `src/services/adminClinicApi.js`, `src/services/clinicApi.js`, `src/services/triageApi.js`, `src/services/slotApi.js`, `src/services/bookingApi.js`, `src/services/adminBookingApi.js` — Axios instance awaiting `auth.authStateReady()`, injecting Bearer `<idToken>`, normalizing `error.apiError`, and redirecting authenticated `401` errors to `/session-expired`.
  - `src/context/AuthContext.jsx`, `src/hooks/useAuth.js`, `src/hooks/useGeolocation.js` — Auth lifecycle (manual login required after email registration) and browser geolocation wrapper.
  - `src/components/Navbar.jsx`, `src/components/Footer.jsx`, `src/components/ProtectedRoute.jsx` — Scroll-direction auto-hide top navbar (`Escape` closing, static non-navigating brand logo on `/login`, unified Owner & Clinic Admin workspace dropdowns without duplicate admin links), global minimal `<Footer />` on non-`/login` pages (`/help`, `/privacy`, `/terms`), and role-guarded `ProtectedRoute`.
  - `src/components/ErrorBoundary.jsx`, `src/components/OfflineBanner.jsx`, `src/components/LegalPage.jsx` — React Error Boundary recovery card, `useSyncExternalStore`-backed online/offline banner, and shared legal document layout.
  - `src/pages/Login.jsx` — Dynamic Log In screen, Register screen with role/invite-code toggle and `/terms` + `/privacy` links, and Forgot Password flow.
  - `src/pages/Dashboard.jsx`, `src/pages/MyPets.jsx` & `src/components/pets/*` (`PetFormModal`, `PetProfileModal`, `DeletePetModal`) — Live Firestore pets list, clickable pet cards, inline CRUD modals, upcoming appointments, recent triage history, and collapsible RBAC verification panel.
  - `src/pages/AdminClinicSetup.jsx`, `src/pages/AdminClinicSettings.jsx` & `src/components/clinic/SpecialtySelector.jsx` — Single-level eyebrow + H1 clinic setup & settings with spaced Leaflet map preview, 7-day hours editor, consultation fee, and canonical specialty tag selector.
  - `src/pages/ClinicLocator.jsx` & `src/components/clinic/*` (`MapView.jsx`, `ClinicCard.jsx`, `clinicUtils.js`) — Split-screen Leaflet Clinic Locator with manual geocode search, GPS toggle, keyword/open-now/radius filters, mobile `List | Map` toggle, `?urgency=...&q=...` deep-link prefill, and Selected Clinic drawer.
  - `src/pages/TeleTriage.jsx` & `src/components/triage/*` (`TriageResultCard.jsx`, `TriageDetailModal.jsx`, `triageUtils.js`) — AI symptom tele-triage intake, urgency-coded result card, and triage history list.
  - `src/pages/AdminSlots.jsx`, `src/pages/BookAppointment.jsx`, `src/pages/BookingReturn.jsx` & `src/components/booking/*` (`AddSlotsModal.jsx`, `HoldCountdownBanner.jsx`, `Modal.jsx`, `bookingUtils.js`) — Single-level eyebrow + H1 daily slot manager, 2-step Owner slot booking & 15-minute atomic hold page, and Maya payment return/polling page.
  - `src/pages/MyAppointments.jsx`, `src/pages/AdminAppointments.jsx` & `src/utils/receiptPdf.js` — Owner `Upcoming` vs `Past & Cancelled` appointments view with client-side `jsPDF` receipt generator, and single-level eyebrow + H1 Clinic Admin `Bookings` queue with `375px` responsive cards, copyable `petvaxShareCode`, `Mark Completed`, and `Cancel` modal.
  - `src/pages/AccountSettings.jsx`, `src/pages/HelpSupport.jsx`, `src/pages/LegalPrivacy.jsx`, `src/pages/LegalTerms.jsx`, `src/pages/SessionExpired.jsx`, `src/pages/NotFound.jsx` — Profile editing & password reset (`/account`), Help & Support FAQ (`/help`), ad-blocker-safe legal pages (`/privacy`, `/terms`), `401` session expired recovery (`/session-expired`), and role-aware `404` fallback (`*`).
  - `src/main.jsx` & `src/App.jsx` — Top-level `<ErrorBoundary>` -> `<BrowserRouter>` -> `<AuthProvider>` tree with lazy-loaded routes and `<Suspense>` fallback.