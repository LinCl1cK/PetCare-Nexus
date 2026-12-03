import { lazy, Suspense } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { AuthProvider } from "./context/AuthContext";
import { useAuth } from "./hooks/useAuth";
import ProtectedRoute from "./components/ProtectedRoute";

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

function AdminVerify() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-petcare-canvas px-4 text-petcare-heading">
      <div className="w-full max-w-md rounded-2xl border border-petcare-border bg-petcare-card p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-petcare-sage">
          <ShieldCheck className="h-6 w-6 text-petcare-primary" />
        </div>
        <h1 className="text-2xl font-bold text-petcare-heading">Clinic Admin Access Verified</h1>
        <p className="mt-2 text-sm text-petcare-heading/70">
          Your CLINIC_ADMIN role was accepted by the route guard.
        </p>
        <Link
          to="/dashboard"
          className="mt-6 inline-flex items-center justify-center rounded-lg bg-petcare-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-petcare-secondary"
        >
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}

/** /dashboard is the owner home; clinic admins land on their clinic workspace instead. */
function DashboardRoute() {
  const { role, clinicId } = useAuth();
  if (role === "CLINIC_ADMIN") {
    return <Navigate to={clinicId ? "/admin/clinic/settings" : "/admin/clinic/setup"} replace />;
  }
  return <Dashboard />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-petcare-canvas text-petcare-heading">
              Loading...
            </div>
          }
        >
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/clinics" element={<ClinicLocator />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardRoute />
                </ProtectedRoute>
              }
            />
            <Route
              path="/pets"
              element={
                <ProtectedRoute allowedRoles={["OWNER"]}>
                  <MyPets />
                </ProtectedRoute>
              }
            />
            <Route
              path="/triage"
              element={
                <ProtectedRoute allowedRoles={["OWNER"]}>
                  <TeleTriage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/book/:clinicId"
              element={
                <ProtectedRoute allowedRoles={["OWNER"]}>
                  <BookAppointment />
                </ProtectedRoute>
              }
            />
            <Route
              path="/bookings/:bookingId/return"
              element={
                <ProtectedRoute allowedRoles={["OWNER"]}>
                  <BookingReturn />
                </ProtectedRoute>
              }
            />
            <Route
              path="/appointments"
              element={
                <ProtectedRoute allowedRoles={["OWNER"]}>
                  <MyAppointments />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/appointments"
              element={
                <ProtectedRoute allowedRoles={["CLINIC_ADMIN"]}>
                  <AdminAppointments />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/slots"
              element={
                <ProtectedRoute allowedRoles={["CLINIC_ADMIN"]}>
                  <AdminSlots />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/clinic/setup"
              element={
                <ProtectedRoute allowedRoles={["CLINIC_ADMIN"]}>
                  <AdminClinicSetup />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/clinic/settings"
              element={
                <ProtectedRoute allowedRoles={["CLINIC_ADMIN"]}>
                  <AdminClinicSettings />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/verify"
              element={
                <ProtectedRoute allowedRoles={["CLINIC_ADMIN"]}>
                  <AdminVerify />
                </ProtectedRoute>
              }
            />
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}
