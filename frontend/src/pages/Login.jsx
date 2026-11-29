import { useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { sendPasswordResetEmail } from "firebase/auth";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { auth } from "../services/firebase";
import Navbar from "../components/Navbar";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Login() {
  const {
    firebaseUser,
    loading,
    authError,
    loginWithEmail,
    registerWithEmail,
    loginWithGoogle,
    clearError,
  } = useAuth();
  const location = useLocation();

  const [mode, setMode] = useState("signin");
  const [accountType, setAccountType] = useState("owner");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [validationError, setValidationError] = useState(null);
  const [info, setInfo] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const isRegister = mode === "register";
  const isAdminTab = accountType === "admin";

  if (!loading && firebaseUser) {
    return <Navigate to={location.state?.from?.pathname || "/dashboard"} replace />;
  }

  const resetMessages = () => {
    setValidationError(null);
    setInfo(null);
    clearError();
  };

  const switchMode = (nextMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    if (nextMode === "register") setAccountType("owner");
    resetMessages();
  };

  const switchAccountType = (nextType) => {
    if (nextType === accountType) return;
    setAccountType(nextType);
    resetMessages();
  };

  const validate = () => {
    if (isRegister) {
      const trimmedName = fullName.trim();
      if (!trimmedName) return "Full name is required.";
      if (trimmedName.length > 100) return "Full name must be 100 characters or fewer.";
    }
    if (!email.trim()) return "Email is required.";
    if (!EMAIL_PATTERN.test(email.trim())) return "Please enter a valid email address.";
    if (!password) return "Password is required.";
    if (password.length < 6) return "Password must be at least 6 characters.";
    return null;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    resetMessages();
    const problem = validate();
    if (problem) {
      setValidationError(problem);
      return;
    }
    setSubmitting(true);
    try {
      if (isRegister) {
        await registerWithEmail(fullName.trim(), email.trim(), password);
      } else {
        await loginWithEmail(email.trim(), password);
      }
    } catch {
      // authError is set by the context and rendered in the banner below.
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    resetMessages();
    setSubmitting(true);
    try {
      await loginWithGoogle();
    } catch {
      // authError is set by the context and rendered in the banner below.
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    resetMessages();
    if (!email.trim() || !EMAIL_PATTERN.test(email.trim())) {
      setValidationError("Enter your email address above, then choose Forgot password.");
      return;
    }
    setSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfo("If an account exists for that email, a password reset link is on its way.");
    } catch (error) {
      setValidationError(
        error?.code === "auth/invalid-email"
          ? "Please enter a valid email address."
          : "We could not send the reset email. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const bannerError = validationError || authError;

  const inputClass =
    "mt-2 w-full rounded-lg border border-petcare-border bg-petcare-card px-4 py-3 text-sm text-petcare-heading placeholder:text-petcare-heading/50 focus:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary/30 disabled:opacity-60";
  const labelClass = "text-sm font-medium text-petcare-heading";

  return (
    <div className="flex min-h-screen flex-col bg-petcare-canvas text-petcare-heading">
      <Navbar
        onLoginClick={() => switchMode("signin")}
        onRegisterClick={() => switchMode("register")}
      />

      <main className="flex-1 px-4 pb-12 pt-8 md:pt-20">
        <div className="mx-auto w-full max-w-[480px]">
          <div className="rounded-xl border border-petcare-border bg-petcare-card p-8 shadow-sm">
            <h1 className="text-3xl font-bold tracking-tight text-petcare-heading">
              {isRegister ? "Create your account" : "Welcome back"}
            </h1>
            <p className="mt-3 text-sm text-petcare-heading/70">
              {isRegister
                ? "Join PetCare Nexus to care for the ones you love."
                : "Log in to care for the ones you love."}
            </p>

            {!isRegister && (
              <div
                className="mt-6 grid grid-cols-2 gap-1 rounded-lg border border-petcare-border bg-petcare-canvas p-1"
                role="tablist"
                aria-label="Account type"
              >
                {[
                  { id: "owner", label: "Pet Owner" },
                  { id: "admin", label: "Clinic Admin" },
                ].map((tab) => {
                  const active = accountType === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      disabled={submitting}
                      onClick={() => switchAccountType(tab.id)}
                      className={`rounded-md px-3 py-2.5 text-sm transition ${
                        active
                          ? "bg-petcare-sage font-semibold text-petcare-heading"
                          : "font-medium text-petcare-heading/60 hover:text-petcare-heading"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            )}

            {bannerError && (
              <div
                role="alert"
                className="mt-6 flex items-start gap-2 rounded-lg border border-petcare-border bg-petcare-sage px-3 py-2.5 text-sm text-petcare-heading"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-petcare-primary" />
                <span>{bannerError}</span>
              </div>
            )}

            {info && (
              <div
                role="status"
                className="mt-6 flex items-start gap-2 rounded-lg border border-petcare-border bg-petcare-sage px-3 py-2.5 text-sm text-petcare-heading"
              >
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-petcare-primary" />
                <span>{info}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
              {isRegister && (
                <div>
                  <label htmlFor="fullName" className={labelClass}>
                    Full name
                  </label>
                  <input
                    id="fullName"
                    type="text"
                    autoComplete="name"
                    maxLength={100}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    disabled={submitting}
                    placeholder="Alex Santos"
                    className={inputClass}
                  />
                </div>
              )}

              <div>
                <label htmlFor="email" className={labelClass}>
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={submitting}
                  placeholder="alex.santos@email.com"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="password" className={labelClass}>
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  placeholder={isRegister ? "At least 6 characters" : "Enter your password"}
                  className={inputClass}
                />
                {!isRegister && (
                  <div className="mt-3 text-right">
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      disabled={submitting}
                      className="text-sm font-medium text-petcare-secondary hover:underline disabled:opacity-60"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-petcare-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-petcare-secondary disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {isRegister ? "Create Account" : "Log In"}
              </button>
            </form>

            {!isAdminTab && (
              <>
                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-petcare-border" />
                  <span className="text-xs uppercase tracking-wide text-petcare-heading/50">
                    or
                  </span>
                  <div className="h-px flex-1 bg-petcare-border" />
                </div>
                <button
                  type="button"
                  onClick={handleGoogle}
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-petcare-border bg-petcare-card px-4 py-3 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <svg className="h-4 w-4" viewBox="0 0 48 48" aria-hidden="true">
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                  Continue with Google
                </button>

                <p className="mt-6 text-center text-sm text-petcare-secondary">
                  {isRegister ? (
                    <>
                      Already have an account?{" "}
                      <button
                        type="button"
                        onClick={() => switchMode("signin")}
                        className="font-medium hover:underline"
                      >
                        Log In
                      </button>
                    </>
                  ) : (
                    <>
                      New to PetCare Nexus?{" "}
                      <button
                        type="button"
                        onClick={() => switchMode("register")}
                        className="font-medium hover:underline"
                      >
                        Register
                      </button>
                    </>
                  )}
                </p>
              </>
            )}

            <p className="mt-6 text-center text-xs text-petcare-heading/60">
              Your pets, appointments, and records — together.
            </p>
          </div>

          <p className="mt-8 text-center text-sm text-petcare-heading/60">
            Trusted care, close to home.
          </p>
        </div>
      </main>
    </div>
  );
}
