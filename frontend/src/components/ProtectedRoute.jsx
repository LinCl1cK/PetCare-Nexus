import { Link, Navigate, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import Navbar from "./Navbar";

export default function ProtectedRoute({ allowedRoles, children }) {
  const { firebaseUser, role, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-petcare-canvas text-petcare-heading">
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
      <div className="min-h-screen bg-petcare-canvas text-petcare-heading">
        <Navbar />
        <main className="mx-auto max-w-7xl px-4 py-10 md:px-8 md:py-16">
          <div className="mx-auto w-full max-w-xl rounded-2xl border border-petcare-border bg-petcare-card p-6 shadow-sm md:p-10">
            <p className="text-6xl font-bold tracking-tight text-petcare-secondary md:text-7xl" aria-hidden="true">
              403
            </p>
            <h1 className="mt-6 text-2xl font-semibold text-petcare-heading md:text-3xl">
              Access Denied
              <span className="sr-only"> (403)</span>
            </h1>
            <p className="mt-4 text-base text-petcare-heading">
              You don’t have permission to view this page.
            </p>
            <p className="mt-3 text-sm text-petcare-heading/70">
              Sign in with an account that has access, or contact support if you believe this is a
              mistake.
            </p>
            <Link
              to="/dashboard"
              className="mt-6 flex w-full items-center justify-center rounded-lg bg-petcare-primary px-5 py-3 text-sm font-semibold text-white transition hover:bg-petcare-secondary"
            >
              Back to Dashboard
            </Link>
            {firebaseUser.email && (
              <p className="mt-5 break-all text-xs text-petcare-heading/60">
                Signed in as {firebaseUser.email}
              </p>
            )}
          </div>
        </main>
      </div>
    );
  }

  return children;
}
