import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import { Loader2 } from "lucide-react";
import Navbar from "../components/Navbar";
import { auth } from "../services/firebase";

export default function SessionExpired() {
  const navigate = useNavigate();
  const [working, setWorking] = useState(false);

  // Clear any stale Firebase session first. Otherwise /login would see a signed-in
  // user, bounce straight back to the dashboard, and hit the same 401 again.
  const handleLogInAgain = async () => {
    setWorking(true);
    try {
      await signOut(auth);
    } catch {
      // Ignore: we still want the person to reach the login screen.
    }
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-petcare-canvas text-petcare-heading">
      <Navbar />
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-[#E2E1D9] bg-white px-6 py-10 text-center shadow-sm md:px-10">
          <p className="text-6xl font-bold tracking-tight text-petcare-secondary md:text-7xl" aria-hidden="true">
            401
          </p>
          <h1 className="mt-6 text-3xl font-bold tracking-tight text-petcare-primary">Session Expired</h1>
          <p className="mt-5 text-base font-semibold text-petcare-heading">Let’s get you signed in again.</p>
          <p className="mt-3 text-sm text-petcare-heading/70">
            For your security, your session has ended. Log in again to access your pets, appointments and account.
          </p>

          <div className="mt-8 flex flex-col gap-3">
            <button
              type="button"
              onClick={handleLogInAgain}
              disabled={working}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-petcare-primary px-5 py-3 text-sm font-semibold text-white transition hover:bg-petcare-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {working && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Log In Again
            </button>
            <Link
              to="/clinics"
              className="inline-flex items-center justify-center rounded-lg border border-[#E2E1D9] bg-white px-5 py-3 text-sm font-semibold text-petcare-heading transition hover:bg-[#E6EFEA] focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary"
            >
              Back to home
            </Link>
          </div>
          <p className="mt-5 text-xs text-petcare-heading/60">You’ll return to your workspace after signing in.</p>
        </div>
      </main>
    </div>
  );
}
