# PetCare Nexus

Pet owner and veterinary clinic platform: clinic locator, AI tele-triage, appointment booking with Maya Checkout, and a clinic admin workspace.

- **Backend:** Spring Boot 4.2.0, Java 21 (`backend/`), deployed to Google Cloud Run
- **Frontend:** React 19, Vite 8, Tailwind CSS v3.4.19 (`frontend/`), deployed to Firebase Hosting
- **Services:** Firebase Auth, Firestore, Maya Checkout, Gemini (triage), Google Maps Geocoding

## Local development

### Prerequisites
- JDK 21, Node.js 20+ and npm
- A Firebase service account JSON saved as `backend/src/main/resources/firebase-service-account.json` (gitignored), or `GOOGLE_APPLICATION_CREDENTIALS` pointing to one

### Backend (http://localhost:8080)
```powershell
cd backend
mvnw.cmd spring-boot:run
```
macOS/Linux: `./mvnw spring-boot:run`

Put local secrets in `backend/src/main/resources/application-local.properties` (gitignored, loaded automatically via `spring.config.import`):
```properties
GOOGLE_MAPS_SERVER_API_KEY=...
GEMINI_API_KEY=...
MAYA_PUBLIC_KEY=...
MAYA_SECRET_KEY=...
```
Every key is optional locally: no Gemini key means rule-based triage, no Maps key means Nominatim geocoding, and no Maya keys means online payment returns `PAYMENT_NOT_CONFIGURED`.

### Frontend (http://localhost:5173)
```bash
cd frontend
npm install
npm run dev
```
Create `frontend/.env.local` with the same `VITE_*` keys as `.env.production.example`, with `VITE_API_BASE_URL=http://localhost:8080`.

## Environment variables

### Backend (Cloud Run env vars / secrets)

| Variable | Required | Default | Used by |
|---|---|---|---|
| `PORT` | auto | `8080` | Cloud Run injects it; `server.port` and the Docker entrypoint read it |
| `CORS_ALLOWED_ORIGINS` | yes (prod) | `http://localhost:5173` | `CorsConfig`; comma-separated, no trailing slash |
| `FRONTEND_BASE_URL` | yes (prod) | `http://localhost:5173` | `app.frontend-base-url`; Maya redirect URLs |
| `MAYA_BASE_URL` | no | `https://pg-sandbox.paymaya.com` | `MayaCheckoutClient`; use `https://pg.paymaya.com` for live |
| `MAYA_PUBLIC_KEY` | yes | blank | `MayaCheckoutClient` (create checkout) |
| `MAYA_SECRET_KEY` | yes (secret) | blank | `MayaCheckoutClient` (fetch status) |
| `GEMINI_API_KEY` | no (secret) | blank | `TriageAiClient`; blank falls back to rules |
| `GOOGLE_MAPS_SERVER_API_KEY` | no (secret) | blank | `GeocodingClient`; blank falls back to Nominatim |
| `GOOGLE_CLOUD_PROJECT` | recommended | none | Set to `petcare-nexus-81cc4` so the Firebase Admin SDK resolves the project ID under Application Default Credentials |
| `GOOGLE_APPLICATION_CREDENTIALS` | no | unset | Local only. Leave unset on Cloud Run |

Firebase credentials resolve in this order: `GOOGLE_APPLICATION_CREDENTIALS` file, then classpath `firebase-service-account.json`, then Application Default Credentials (the Cloud Run runtime service account).

### Frontend (Vite build-time, `frontend/.env.production`)

| Variable | Description |
|---|---|
| `VITE_API_BASE_URL` | Cloud Run service URL, no trailing slash |
| `VITE_FIREBASE_API_KEY` | Firebase web app API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | `petcare-nexus-81cc4.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | `petcare-nexus-81cc4` |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase storage bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase messaging sender ID |
| `VITE_FIREBASE_APP_ID` | Firebase app ID |

These values are bundled into public JavaScript. Never put secrets in `VITE_*` variables.

## Deployment

### 1. Backend to Cloud Run

One-time setup: store secrets in Secret Manager and grant the Cloud Run runtime service account access to them, plus Firebase Admin and Firestore roles (for example `roles/firebase.sdkAdminServiceAgent` and `roles/datastore.user`).

```bash
printf '%s' "<value>" | gcloud secrets create maya-secret-key --data-file=-
# repeat for maya-public-key, gemini-api-key, google-maps-server-api-key
```

Deploy (builds `backend/Dockerfile` with Cloud Build). The `^@^` prefix changes the delimiter so the comma-separated CORS value survives:

```bash
gcloud run deploy petcare-nexus-api \
  --source backend \
  --project petcare-nexus-81cc4 \
  --region asia-southeast1 \
  --allow-unauthenticated \
  --memory 512Mi \
  --set-env-vars "^@^CORS_ALLOWED_ORIGINS=https://petcare-nexus-81cc4.web.app,https://petcare-nexus-81cc4.firebaseapp.com@FRONTEND_BASE_URL=https://petcare-nexus-81cc4.web.app@MAYA_BASE_URL=https://pg-sandbox.paymaya.com@GOOGLE_CLOUD_PROJECT=petcare-nexus-81cc4" \
  --set-secrets "MAYA_PUBLIC_KEY=maya-public-key:latest,MAYA_SECRET_KEY=maya-secret-key:latest,GEMINI_API_KEY=gemini-api-key:latest,GOOGLE_MAPS_SERVER_API_KEY=google-maps-server-api-key:latest"
```

Copy the service URL printed at the end (`https://petcare-nexus-api-xxxx.a.run.app`).

### 2. Frontend to Firebase Hosting

```bash
cd frontend
cp .env.production.example .env.production   # fill in VITE_API_BASE_URL and VITE_FIREBASE_*
npm install
npm run build && npm run lint
firebase deploy --only hosting
```

`firebase.json` serves `dist/`, rewrites all routes to `/index.html` (SPA), caches `/assets/**` as immutable, and sets `no-cache` on `/index.html`.

## Post-deploy checklist

- [ ] **Firebase Auth → Settings → Authorized domains:** add `petcare-nexus-81cc4.web.app` and `petcare-nexus-81cc4.firebaseapp.com` (and any custom domain).
- [ ] **Maya Checkout:** make sure the success, failure and cancel redirect URLs resolve under `FRONTEND_BASE_URL` (for example `/bookings/:bookingId/return`), and that the webhook points to `https://<cloud-run-url>/api/webhooks/maya`.
- [ ] `CORS_ALLOWED_ORIGINS` matches the Hosting origins exactly (scheme included, no trailing slash).
- [ ] Open the Hosting URL, sign in, and confirm `/api/me/bootstrap` succeeds in the browser network tab.
- [ ] Visit `/does-not-exist` and confirm the 404 page appears.

## Pre-release verification

```bash
cd backend && ./mvnw clean package -DskipTests
docker build -t petcare-nexus-api backend      # if Docker is installed
cd ../frontend && npm run build && npm run lint
```

## Desktop & Mobile builds

Requires Rust (`rustup`) and Visual Studio C++ Build Tools for Windows desktop builds, or Android Studio / Android SDK for mobile builds.

```bash
cd frontend
npm run build

# Windows Desktop (dev or installer build)
npx tauri dev
npx tauri build

# Android Mobile (sync web assets and open in Android Studio)
npx cap sync android
npx cap open android
