import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import Navbar from "../components/Navbar";
import { useAuth } from "../hooks/useAuth";

function getPrimaryAction(role, clinicId, isSignedIn) {
  if (role === "CLINIC_ADMIN") {
    return {
      label: "Open Clinic Bookings",
      to: clinicId ? "/admin/appointments" : "/admin/clinic/setup",
    };
  }
  if (role === "OWNER" || isSignedIn) {
    return { label: "Back to Dashboard", to: "/dashboard" };
  }
  return { label: "Browse Clinics", to: "/clinics" };
}

export default function NotFound() {
  const { firebaseUser, role, clinicId } = useAuth();
  const action = getPrimaryAction(role, clinicId, Boolean(firebaseUser));

  return (
    <div className="min-h-screen overflow-x-hidden bg-petcare-canvas text-petcare-heading">
      <Navbar />
      <main className="mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-petcare-sage">
          <Compass className="h-7 w-7 text-petcare-primary" aria-hidden="true" />
        </div>
        <p className="text-sm font-semibold uppercase tracking-wide text-petcare-primary">Error 404</p>
        <h1 className="mt-1 text-3xl font-bold">Page not found</h1>
        <p className="mt-3 text-sm text-petcare-heading/70">
          The page you're looking for doesn't exist or may have moved.
        </p>
        <Link
          to={action.to}
          className="mt-8 inline-flex items-center justify-center rounded-lg bg-petcare-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-petcare-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-petcare-primary focus-visible:ring-offset-2"
        >
          {action.label}
        </Link>
        {role === "OWNER" && (
          <Link
            to="/clinics"
            className="mt-3 rounded-lg px-3 py-2 text-sm font-medium text-petcare-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-petcare-primary"
          >
            Find a clinic
          </Link>
        )}
      </main>
    </div>
  );
}
