# PetCare Nexus

Full-stack veterinary clinic discovery, AI tele-triage, and appointment booking platform built with **Spring Boot 4.2 (Java 21)**, **React 19 + Vite + Tailwind CSS v3.4**, **Firebase Authentication**, and **Cloud Firestore**.

## Prerequisites
- **Java 21** (JDK 21) & Maven Wrapper (`mvnw` / `mvnw.cmd`)
- **Node.js 20+** & npm
- **Firebase Project** (`petcare-nexus-81cc4`) with Email/Password & Google Sign-In enabled and Cloud Firestore (`asia-southeast1`)

## Environment Setup

### 1. Backend (`backend/`)
1. Place your Firebase Admin SDK service account JSON at:
   `backend/src/main/resources/firebase-service-account.json`
2. Create a gitignored local properties file `backend/src/main/resources/application-local.properties`:
   ```properties
   GOOGLE_MAPS_SERVER_API_KEY=your_google_maps_api_key_or_leave_blank_for_nominatim_fallback