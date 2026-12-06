import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import Footer from "./components/Footer";
import OfflineBanner from "./components/OfflineBanner";
// Sprint 1–7 pages
const ClinicLocator = lazy(() => import("./pages/ClinicLocator"));
const Login = lazy(() => import("./pages/Login"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const MyPets = lazy(() => import("./pages/MyPets"));
const TeleTriage = lazy(() => import("./pages/TeleTriage"));
const AdminClinicSetup = lazy(() => import("./pages/AdminClinicSetup"));
const AdminClinicSettings = lazy(() => import("./pages/AdminClinicSettings"));
const AdminSlots = lazy(() => import("./pages/AdminSlots"));
const BookAppointment = lazy(() => import("./pages/BookAppointment"));
const BookingReturn = lazy(() => import("./pages/BookingReturn"));
const MyAppointments = lazy(() => import("./pages/MyAppointments"));
const AdminAppointments = lazy(() => import("./pages/AdminAppointments"));
const NotFound = lazy(() => import("./pages/NotFound"));

// Sprint 8 pages
const AccountSettings = lazy(() => import("./pages/AccountSettings"));
const HelpSupport = lazy(() => import("./pages/HelpSupport"));

const LegalPrivacy = lazy(() => import("./pages/LegalPrivacy"));
const LegalTerms = lazy(() => import("./pages/LegalTerms"));
const SessionExpired = lazy(() => import("./pages/SessionExpired"));

const OWNER = ["OWNER"];
const ADMIN = ["CLINIC_ADMIN"];
const OWNER_OR_ADMIN = ["OWNER", "CLINIC_ADMIN"];

function PageFallback() {
  return (
    <div role="status" className="flex min-h-[50vh] items-center justify-center text-sm text-petcare-heading/70">
      Loading…
    </div>
  );
}

export default function App() {
  const { pathname } = useLocation();
  const showFooter = pathname !== "/login";

  return (
    <>
      <OfflineBanner />
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<Navigate to="/clinics" replace />} />
          <Route path="/clinics" element={<ClinicLocator />} />
          <Route path="/login" element={<Login />} />

          {/* Pet owner */}
          <Route path="/dashboard" element={<ProtectedRoute allowedRoles={OWNER}><Dashboard /></ProtectedRoute>} />
          <Route path="/pets" element={<ProtectedRoute allowedRoles={OWNER}><MyPets /></ProtectedRoute>} />
          <Route path="/triage" element={<ProtectedRoute allowedRoles={OWNER}><TeleTriage /></ProtectedRoute>} />
          <Route path="/book/:clinicId" element={<ProtectedRoute allowedRoles={OWNER}><BookAppointment /></ProtectedRoute>} />
          <Route path="/bookings/:bookingId/return" element={<ProtectedRoute allowedRoles={OWNER}><BookingReturn /></ProtectedRoute>} />
          <Route path="/appointments" element={<ProtectedRoute allowedRoles={OWNER}><MyAppointments /></ProtectedRoute>} />

          {/* Clinic admin */}
          <Route path="/admin/clinic/setup" element={<ProtectedRoute allowedRoles={ADMIN}><AdminClinicSetup /></ProtectedRoute>} />
          <Route path="/admin/clinic/settings" element={<ProtectedRoute allowedRoles={ADMIN}><AdminClinicSettings /></ProtectedRoute>} />
          <Route path="/admin/slots" element={<ProtectedRoute allowedRoles={ADMIN}><AdminSlots /></ProtectedRoute>} />
          <Route path="/admin/appointments" element={<ProtectedRoute allowedRoles={ADMIN}><AdminAppointments /></ProtectedRoute>} />

          {/* Sprint 8 */}
          <Route path="/account" element={<ProtectedRoute allowedRoles={OWNER_OR_ADMIN}><AccountSettings /></ProtectedRoute>} />
          <Route path="/help" element={<HelpSupport />} />
          <Route path="/privacy" element={<LegalPrivacy />} />
          <Route path="/terms" element={<LegalTerms />} />
          <Route path="/session-expired" element={<SessionExpired />} />

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      {showFooter && <Footer />}
    </>
  );
}
