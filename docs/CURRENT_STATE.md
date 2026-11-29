# PetCare Nexus — Current Codebase State

> **Purpose:** Living snapshot of what actually exists on disk right now.
> **Locked Target Spec:** `docs/ARCHITECTURE.md` (v4 image-free Markdown spec; source `.docx`: `PetCare Nexus System Architecture & UI Wireframes_v4.docx`).
> **Rule:** Update this file at the end of every sprint before starting a new AI session.

---

## 1. Sprint Progress
- [x] **Sprint 0:** Repo structure, Firebase project (`petcare-nexus-81cc4`), Spring Boot + React/Vite scaffold, Tailwind theme, and `GET /api/health` verified across `5173 -> 8080`.
- [x] **Sprint 1:** Firebase Admin SDK initialization, `FirebaseTokenFilter`, `SecurityConfig` RBAC (`OWNER` vs `CLINIC_ADMIN`), uniform `ApiError` handling, transactional `POST /api/me/bootstrap`, React `AuthContext`, Axios Bearer token interceptor, `Login.jsx`, `Dashboard.jsx`, and `ProtectedRoute.jsx` *(compiled & audited; run 5-step live smoke test)*.
- [ ] **Sprint 2 (Next):** Pets CRUD, Clinic Admin onboarding/claim & settings, Geocoding on clinic save (`geohash4`).
- [ ] **Sprint 3:** Clinic search (`GET /api/clinics/search`), `useGeolocation`, split-screen Google Maps locator.
- [ ] **Sprint 4:** AI tele-triage (`POST /api/triage`), urgency cards, clinic deep-link.
- [ ] **Sprint 5:** Time slots CRUD, atomic Firestore hold transaction (15 min), countdown UI, `@Scheduled` expiry job.
- [ ] **Sprint 6:** PayMongo Checkout Session, return page polling, HMAC webhook (`POST /api/webhooks/paymongo`).
- [ ] **Sprint 7:** Admin operations queue, copyable `petvaxShareCode`, owner dashboard, cancel flow, client-side PDF receipt.
- [ ] **Sprint 8:** Responsive/error polish and deployment (Cloud Run + Firebase Hosting).

---

## 2. Repository & Infrastructure Reality
- **Monorepo Root:** `petcare-nexus/`
  - `backend/` — Spring Boot REST API
  - `frontend/` — React + Vite SPA
  - `docs/` — `ARCHITECTURE.md` (v4), `CURRENT_STATE.md`, and reference `.docx` files
  - `.gitignore` — Excludes `*service-account*.json`, `.env*`, `backend/target/`, `frontend/node_modules/`, `frontend/dist/`.
- **Firebase Project (`petcare-nexus-81cc4`):**
  - Isolated from PetVax Tracker.
  - **Auth:** Email/Password and Google Sign-In enabled.
  - **Firestore:** Region `asia-southeast1` (Singapore), Production mode, client rules locked (`allow read, write: if false;`).
  - **Admin Credentials:** `backend/src/main/resources/firebase-service-account.json` (local only, gitignored).

---

## 3. Backend Inventory (`petcare-nexus/backend`)
- **Stack:** Java `21`, Spring Boot `4.2.0`, Maven (`pom.xml`), base package `com.petcarenexus` (`17` main sources + `1` test source verified via `mvnw.cmd clean test-compile`).
- **Dependencies:** `spring-boot-starter-web`, `spring-boot-starter-security`, `spring-boot-starter-validation`, `lombok`, `com.google.firebase:firebase-admin:9.4.3`, `ch.hsr:geohash:1.4.0` (no JPA/SQL).
- **Packages under `src/main/java/com/petcarenexus/`:**
  `config`, `security`, `controller`, `service`, `repository`, `integration/maps`, `integration/paymongo`, `integration/triage`, `webhook`, `dto`, `domain`, `exception`
- **Implemented Files & Audit Invariants:**
  - `BackendApplication.java` — Main entry point.
  - `config/CorsConfig.java` — Allows `http://localhost:5173`, methods `GET, POST, PUT, PATCH, DELETE, OPTIONS`, all headers, credentials on `/api/**`.
  - `config/FirebaseConfig.java` — Initializes `FirebaseApp` once (`GOOGLE_APPLICATION_CREDENTIALS` or classpath `firebase-service-account.json`) and exposes `FirebaseAuth` and `Firestore` beans.
  - `security/AuthUser.java` & `security/FirebaseTokenFilter.java` — Verifies Bearer ID tokens (`FirebaseAuth.verifyIdToken`); tokens without a `role` custom claim remain authenticated to call `/api/me/bootstrap` while holding zero `OWNER` or `CLINIC_ADMIN` authorities.
  - `security/SecurityConfig.java` — Stateless sessions, CSRF disabled, CORS enabled; `permitAll` on `GET /api/health`, `GET /api/clinics/search`, `GET /api/clinics/*/slots`, `POST /api/webhooks/paymongo`; `hasRole("CLINIC_ADMIN")` on `/api/admin/**`; `authenticated()` on `/api/me/bootstrap`; `hasRole("OWNER")` on remaining `/api/**`; JSON `ApiError` responses on 401/403.
  - `dto/BootstrapRequest.java` & `dto/BootstrapResponse.java` — Payload and response contracts for user bootstrap.
  - `repository/UserRepository.java` & `service/MeService.java` — `POST /api/me/bootstrap` runs inside a Firestore transaction (`runTransaction`) so concurrent requests cannot overwrite an existing `CLINIC_ADMIN` record, and syncs Firebase custom claims (`role`, `clinicId`) from the persisted record.
  - `controller/HealthController.java`, `controller/MeController.java`, `controller/AdminController.java` — `GET /api/health`, `POST /api/me/bootstrap`, and `GET /api/admin/ping`.
  - `exception/ApiError.java`, `exception/ApiException.java`, `exception/GlobalExceptionHandler.java` — Uniform `{ timestamp, status, code, message, details }` JSON errors without stack traces or raw tokens.

---

## 4. Frontend Inventory (`petcare-nexus/frontend`)
- **Stack:** React + Vite (ESLint), Tailwind CSS `v3.4.19` (`postcss`, `autoprefixer`, `13.78 kB` verified CSS bundle).
- **Packages Installed:** `react-router-dom`, `axios`, `firebase`, `lucide-react`.
- **Folders under `src/`:** `pages`, `components`, `hooks`, `services`, `context`.
- **Implemented Files & Audit Invariants:**
  - `.env.local` — Defines `VITE_API_BASE_URL=http://localhost:8080` and `VITE_FIREBASE_*` config keys.
  - `tailwind.config.js` & `src/index.css` — `Inter` sans font + `petcare` (`primary: #164A41`, `secondary: #2D7A6E`, `heading: #18382E`, `canvas: #F7F7F2`, `card: #FFFFFF`, `sage: #E6EFEA`, `border: #E2E1D9`) and `triage` (`emergency`, `urgent`, `routine`) tokens.
  - `src/services/firebase.js` — Initializes Firebase app and exports `app`, `auth`, and `googleProvider`.
  - `src/services/api.js` & `src/services/meApi.js` — Axios instance injecting `Authorization: Bearer <idToken>`, attaching normalized `error.apiError`, plus `bootstrapProfile` and `pingAdmin`.
  - `src/context/AuthContext.jsx` & `src/hooks/useAuth.js` — Manages `onAuthStateChanged`, `POST /api/me/bootstrap`, `registerWithEmail` (preserves `fullName` before `updateProfile` settles), `loginWithEmail`, `loginWithGoogle`, `refreshClaims()` (bootstraps/syncs profile before forcing `getIdToken(true)` when claims differ), and `logout`.
  - `src/components/Navbar.jsx` & `src/components/ProtectedRoute.jsx` — Public/authenticated top navigation and role-gated route wrapper (`allowedRoles`).
  - `src/pages/Login.jsx` & `src/pages/Dashboard.jsx` — Wireframe-matched Log In / Register screen (2.11–2.12 + password reset) and Owner Dashboard (2.4 + collapsible Sprint 1 RBAC verification panel).
  - `src/App.jsx` & `src/main.jsx` — Routes `/login`, `/dashboard`, and `/admin/verify` (`CLINIC_ADMIN` only).

---

## 5. Sprint 1 Live Smoke Test Checklist
1. Unauthenticated visit to `http://localhost:5173/dashboard` redirects to `/login`.
2. Email registration on `/login` creates `users/{uid}` in Firestore (`role: "OWNER"`, `clinicId: null`) and loads `/dashboard`.
3. Clicking **Test Admin Ping** as `OWNER` returns `HTTP 403 FORBIDDEN`, and `/admin/verify` blocks access.
4. **Continue with Google** signs in and bootstraps cleanly.
5. Manually updating `users/{uid}` in Firestore to `role: "CLINIC_ADMIN"` and `clinicId: "test-clinic-1"`, then clicking **Refresh Claims** on `/dashboard`, makes **Test Admin Ping** return `HTTP 200` and unlocks `/admin/verify`.