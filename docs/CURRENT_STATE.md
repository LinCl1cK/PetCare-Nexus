# PetCare Nexus — Current Codebase State

> **Purpose:** Living snapshot of what actually exists on disk right now.
> **Locked Target Spec:** `docs/ARCHITECTURE.md` (v4 image-free Markdown spec; source `.docx`: `PetCare Nexus System Architecture & UI Wireframes_v4.docx`).
> **Rule:** Update this file at the end of every sprint before starting a new AI session.

---

## 1. Sprint Progress
- [x] **Sprint 0:** Repo structure, Firebase project (`petcare-nexus-81cc4`), Spring Boot 4.2 + React/Vite 8 scaffold, Tailwind v3.4 theme, and `GET /api/health` verified across `5173 -> 8080`.
- [x] **Sprint 1:** Firebase Admin SDK with `GzipTolerantHttpTransport`, `FirebaseTokenFilter`, `SecurityConfig` RBAC (`OWNER` vs `CLINIC_ADMIN`), uniform `ApiError` handling, transactional `POST /api/me/bootstrap` (`firstName`, `lastName`, `fullName`), React `AuthContext` (manual login required after registration), Axios Bearer token interceptor, `Login.jsx`, and `ProtectedRoute.jsx`.
- [x] **Sprint 2:** Pets CRUD (`/api/pets`, `MyPets.jsx`, clickable pet cards + modals), Clinic Admin invite pre-validation & one-time claim (`/api/admin/clinic/validate-invite`, `/api/admin/clinic/claim`), Clinic Admin onboarding & settings (`/api/admin/clinic`, `/api/admin/clinic/geocode`, `AdminClinicSetup.jsx`, `AdminClinicSettings.jsx`), and server geocoding (`geohash`, `geohash4`) with Google Maps + OpenStreetMap Nominatim fallback.
- [x] **Sprint 3:** Public clinic search (`GET /api/clinics/search` with 9-cell `geohash4` + Haversine distance), public address geocoding, `useGeolocation`, and Leaflet Clinic Locator (`/clinics`).
- [ ] **Sprint 4:** AI tele-triage (`POST /api/triage`), urgency cards, clinic deep-link.
- [ ] **Sprint 5:** Time slots CRUD, atomic Firestore hold transaction (15 min), countdown UI, `@Scheduled` expiry job.
- [ ] **Sprint 6:** PayMongo Checkout Session, return page polling, HMAC webhook (`POST /api/webhooks/paymongo`).
- [ ] **Sprint 7:** Admin operations queue, copyable `petvaxShareCode`, owner dashboard, cancel flow, client-side PDF receipt.
- [ ] **Sprint 8:** Smart auto-hide navbar, responsive/error polish, and deployment (Cloud Run + Firebase Hosting).

---

## 2. Repository & Infrastructure Reality
- **Monorepo Root:** `petcare-nexus/` (`https://github.com/LinCl1cK/PetCare-Nexus`)
  - `backend/` — Spring Boot REST API
  - `frontend/` — React + Vite SPA
  - `docs/` — `ARCHITECTURE.md` (v4), `CURRENT_STATE.md`, and `PetCareNexus-Autentico-LinmarrLorenz-3B-PD2.pdf`
  - `README.md` — Setup and execution instructions
  - `.gitignore` — Excludes `*service-account*.json`, `.env*`, `*.local`, `application-local.properties`, `backend/target/`, `frontend/node_modules/`, `frontend/dist/`.
- **Firebase Project (`petcare-nexus-81cc4`):**
  - Isolated from PetVax Tracker.
  - **Auth:** Email/Password and Google Sign-In enabled.
  - **Firestore:** Region `asia-southeast1` (Singapore), Production mode, client rules locked (`allow read, write: if false;`).
  - **Collections Active:** `users/{uid}`, `pets/{petId}`, `clinics/{clinicId}`, `clinicInvites/{UPPERCASE_CODE}`.
  - **Admin Credentials:** `backend/src/main/resources/firebase-service-account.json` (local only, gitignored).

---

## 3. Backend Inventory (`petcare-nexus/backend`)
- **Stack:** Java `21`, Spring Boot `4.2.0`, Maven (`pom.xml`), base package `com.petcarenexus` (compiled & verified via `mvnw.cmd clean test-compile`).
- **Dependencies:** `spring-boot-starter-web`, `spring-boot-starter-security`, `spring-boot-starter-validation`, `lombok`, `com.google.firebase:firebase-admin:9.4.3`, `ch.hsr:geohash:1.4.0` (no JPA/SQL).
- **Packages under `src/main/java/com/petcarenexus/`:**
  `config`, `security`, `controller`, `service`, `repository`, `integration/maps`, `integration/paymongo`, `integration/triage`, `webhook`, `dto`, `domain`, `exception`
- **Implemented Files & Invariants:**
  - `BackendApplication.java` — Main entry point.
  - `config/CorsConfig.java` & `config/RestClientConfig.java` — CORS for `http://localhost:5173` on `/api/**` and Spring `RestClient` bean.
  - `config/FirebaseConfig.java` & `config/GzipTolerantHttpTransport.java` — Initializes `FirebaseApp` once (`petcare-nexus-81cc4`), strips false `gzip` headers when GZIP magic bytes (`0x1f 0x8b`) are absent during Google certificate fetches, and exposes `FirebaseAuth` and `Firestore` beans.
  - `security/AuthUser.java` & `security/FirebaseTokenFilter.java` — Verifies Bearer ID tokens (`FirebaseAuth.verifyIdToken`); tokens without a `role` custom claim remain authenticated to reach `/api/me/bootstrap` while holding zero `OWNER` or `CLINIC_ADMIN` authorities.
  - `security/SecurityConfig.java` — Stateless sessions, CSRF disabled, CORS enabled; `permitAll` on `GET /api/health`, `GET /api/clinics/search`, `GET /api/clinics/geocode`, `GET /api/clinics/*/slots`, `POST /api/webhooks/paymongo`, and `POST /api/admin/clinic/validate-invite`; `.authenticated()` on `POST /api/me/bootstrap` and `POST /api/admin/clinic/claim`; `hasRole("CLINIC_ADMIN")` on `/api/admin/**`; `hasRole("OWNER")` on remaining `/api/**`; JSON `ApiError` responses on 401/403.
  - `dto/BootstrapRequest.java`, `dto/BootstrapResponse.java`, `repository/UserRepository.java`, `service/MeService.java`, `controller/MeController.java` — `POST /api/me/bootstrap` runs inside a Firestore transaction (`runTransaction`), persists `firstName`, `lastName`, `fullName`, `email`, `role`, and `clinicId` without overwriting existing `CLINIC_ADMIN` records, and syncs Firebase custom claims.
  - `dto/*Pet*`, `repository/PetRepository.java`, `service/PetService.java`, `controller/PetController.java` — `GET /api/pets`, `POST /api/pets`, `PATCH /api/pets/{petId}`, `DELETE /api/pets/{petId}` scoped strictly to `authUser.uid()` with `^PV-[A-Z0-9]{4}-[A-Z0-9]{5}$` validation (`404 PET_NOT_FOUND`, `403 NOT_YOUR_PET`, `422 VALIDATION_ERROR`).
  - `integration/maps/GeocodingClient.java` — Geocodes addresses using Google Maps Geocoding API when `GOOGLE_MAPS_SERVER_API_KEY` is configured and valid, falling back automatically to OpenStreetMap Nominatim (`User-Agent: PetCareNexus/1.0`) when Google is unconfigured or returns `REQUEST_DENIED`.
  - `dto/*Clinic*`, `dto/ClaimAdmin*`, `repository/ClinicRepository.java`, `service/ClinicService.java`, `controller/AdminClinicController.java`, `controller/AdminController.java` — `GET /api/admin/ping`, `POST /api/admin/clinic/validate-invite`, `POST /api/admin/clinic/claim` (transactional `clinicInvites/{UPPERCASE_CODE}` redemption), `GET /api/admin/clinic/geocode`, `GET /api/admin/clinic`, `POST /api/admin/clinic` (computes `lat`, `lng`, `geohash`, `geohash4`, links `users/{uid}.clinicId`, sets custom claims), and `PATCH /api/admin/clinic`.
  - `ClinicSearchService.java`, `ClinicController.java`, and `ClinicSearchItemDto.java` — public geohash-cell lookup, distance and filter results, and address geocoding (`GET /api/clinics/search`, `GET /api/clinics/geocode`).
  - `exception/ApiError.java`, `exception/ApiException.java`, `exception/GlobalExceptionHandler.java` — Uniform `{ timestamp, status, code, message, details }` JSON errors (`422 VALIDATION_ERROR` on Jakarta/constraint validation failures).

---

## 4. Frontend Inventory (`petcare-nexus/frontend`)
- **Stack:** React + Vite `8.4.0` (ESLint), Tailwind CSS `v3.4.19` (`postcss`, `autoprefixer`; production build emits 25.85 kB main CSS and 14.80 kB ClinicLocator CSS, with a 448.17 kB largest JS chunk).
- **Packages Installed:** `react-router-dom`, `axios`, `firebase`, `lucide-react`, `leaflet`.
- **Folders under `src/`:** `pages`, `components`, `components/clinic`, `components/pets`, `hooks`, `services`, `context`.
- **Implemented Files & Invariants:**
  - `.env.local` — Defines `VITE_API_BASE_URL=http://localhost:8080` and `VITE_FIREBASE_*` config keys.
  - `tailwind.config.js` & `src/index.css` — `Inter` sans font + `petcare` (`primary: #164A41`, `secondary: #2D7A6E`, `heading: #18382E`, `canvas: #F7F7F2`, `card: #FFFFFF`, `sage: #E6EFEA`, `border: #E2E1D9`) and `triage` (`emergency`, `urgent`, `routine`) tokens.
  - `src/services/firebase.js` — Initializes Firebase app and exports `app`, `auth`, and `googleProvider`.
  - `src/services/api.js`, `src/services/meApi.js`, `src/services/petApi.js`, `src/services/adminClinicApi.js` — Axios instance awaiting `auth.authStateReady()` and injecting a fresh Bearer `<idToken>` per request, attaching normalized `error.apiError`.
  - `src/context/AuthContext.jsx` & `src/hooks/useAuth.js` — `registerWithEmail` creates the Firebase user, sets `displayName`, bootstraps profile (and claims clinic invite if provided), then signs out and clears state so users log in manually; `loginWithEmail`, `loginWithGoogle`, `refreshClaims()`, and `logout` resolve role/clinic state cleanly.
  - `src/components/Navbar.jsx` & `src/components/ProtectedRoute.jsx` — Role-conditional navigation (`OWNER` -> My dashboard, My pets; `CLINIC_ADMIN` -> Clinic setup or Clinic settings) and styled `403 Access Denied` screen.
  - `src/pages/Login.jsx` — Dynamic Log In screen (no role tabs on Log In, email prefill after registration, Forgot password) and Register screen (`First name`, `Last name`, `Email`, `Password` [8+ chars, uppercase, lowercase, number], `Confirm password`, and `Pet Owner` / `Clinic Admin` invite-code toggle).
  - `src/pages/Dashboard.jsx`, `src/pages/MyPets.jsx` & `src/components/pets/*` (`PetFormModal`, `PetProfileModal`, `DeletePetModal`) — Live Firestore pets list, clickable pet cards opening `PetProfileModal` (with copyable PetVax share code), inline add/edit/delete flows, and collapsible Sprint 1 RBAC verification panel.
  - `src/pages/AdminClinicSetup.jsx` & `src/pages/AdminClinicSettings.jsx` — First-run clinic setup and ongoing clinic settings with address locate preview, 7-day opening hours editor, consultation fee, specialties, and `externalClinicCode`.
  - `src/pages/ClinicLocator.jsx`, `src/hooks/useGeolocation.js`, `src/services/clinicApi.js`, and `src/components/clinic/*` — Public clinic search, address lookup, location selection, Leaflet map, result cards, and clinic form utilities.
  - `src/App.jsx` & `src/main.jsx` — Route-level `React.lazy()` + `<Suspense>` routing for `/login`, `/clinics`, `/dashboard`, `/pets`, `/admin/clinic/setup`, `/admin/clinic/settings`, and `/admin/verify`.

---

## 5. Sprint 1–2 Regression Smoke Test Checklist
1. An unauthenticated visit to `/dashboard` redirects to `/login`; `/clinics` remains public.
2. Email registration creates an `OWNER` profile, signs out, and prompts the user to log in manually; a successful login opens `/dashboard`.
3. An `OWNER` can use `/pets`; clinic-admin routes remain blocked, and the admin ping returns `403 FORBIDDEN`.
4. Clinic invite validation is public, invite claiming requires authentication, and a claimed admin can access clinic setup/settings.
5. Clinic create/update and user linking remain transactional; existing invite validation, claim, and clinic lookup operations remain available.