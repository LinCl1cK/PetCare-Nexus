import { Link, Navigate, useLocation } from "react-router-dom";
import { Loader2, ShieldAlert } from "lucide-react";
import { useAuth } from "../hooks/useAuth";

export default function ProtectedRoute({ allowedRoles, children }) {
  const { firebaseUser, role, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-petcare-canvas text-petcare-heading flex items-center justify-center">
        <div className="flex flex-col items-center gap-3" role="status" aria-live="polite">
          <Loader2 className="h-8 w-8 animate-spin text-petcare-primary" />
          <p className="text-sm font-medium">Loading your account...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    return (
      <div className="min-h-screen bg-petcare-canvas text-petcare-heading flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-petcare-border bg-petcare-card p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-petcare-sage">
            <ShieldAlert className="h-6 w-6 text-petcare-primary" />
          </div>
          <h1 className="text-2xl font-bold text-petcare-heading">403 Access Denied</h1>
          <p className="mt-2 text-sm text-petcare-heading/70">
            You do not have permission to view this page.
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

  return children;
}
