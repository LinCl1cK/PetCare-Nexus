import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";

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

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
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
      </AuthProvider>
    </BrowserRouter>
  );
}
