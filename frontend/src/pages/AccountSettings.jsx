import { useState } from "react";
import { Link } from "react-router-dom";
import { sendPasswordResetEmail, updateProfile } from "firebase/auth";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import Navbar from "../components/Navbar";
import { useAuth } from "../hooks/useAuth";
import { auth } from "../services/firebase";
import { bootstrapProfile } from "../services/meApi";

const MAX_NAME = 50;
const ROLE_LABEL = { OWNER: "Pet Owner", CLINIC_ADMIN: "Clinic Admin" };

const CARD = "rounded-2xl border border-[#E2E1D9] bg-white p-6 md:p-8";
const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary";
const inputClass =
  "mt-2 w-full rounded-lg border border-petcare-border bg-petcare-card px-4 py-3 text-sm text-petcare-heading placeholder:text-petcare-heading/50 focus:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary/30 disabled:opacity-60";
const labelClass = "text-sm font-medium text-petcare-heading";
const btnPrimary = `inline-flex w-full items-center justify-center gap-2 rounded-lg bg-petcare-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-petcare-secondary ${FOCUS} focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60`;

function splitName(displayName) {
  const [first = "", ...rest] = (displayName || "").trim().split(/\s+/);
  return { firstName: first, lastName: rest.join(" ") };
}

function Banner({ tone, children }) {
  const error = tone === "error";
  const Icon = error ? AlertCircle : Check;
  return (
    <div
      role={error ? "alert" : "status"}
      className={`mt-5 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${
        error
          ? "border-red-200 bg-red-50 text-red-800"
          : "border-petcare-border bg-petcare-sage text-petcare-heading"
      }`}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${error ? "text-red-700" : "text-petcare-primary"}`} aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

export default function AccountSettings() {
  const { firebaseUser, profile, role, clinicId, refreshClaims } = useAuth();

  const [names, setNames] = useState(() => {
    if (profile?.firstName || profile?.lastName) {
      return { firstName: profile.firstName || "", lastName: profile.lastName || "" };
    }
    return splitName(firebaseUser?.displayName);
  });
  const [saved, setSaved] = useState(names); // last persisted values, for the dirty check
  const [saving, setSaving] = useState(false);
  const [profileNotice, setProfileNotice] = useState(null); // { tone, text }

  const [resetting, setResetting] = useState(false);
  const [resetNotice, setResetNotice] = useState(null);

  const email = firebaseUser?.email || profile?.email || "";
  const displayName =
    `${saved.firstName} ${saved.lastName}`.trim() || firebaseUser?.displayName || email.split("@")[0] || "Your account";
  const clinicAdmin = role === "CLINIC_ADMIN";
  const dirty = names.firstName.trim() !== saved.firstName || names.lastName.trim() !== saved.lastName;

  const setField = (field) => (event) => {
    setNames((current) => ({ ...current, [field]: event.target.value }));
    setProfileNotice(null);
  };

  const validate = () => {
    const first = names.firstName.trim();
    const last = names.lastName.trim();
    if (!first) return "First name is required.";
    if (first.length > MAX_NAME) return `First name must be ${MAX_NAME} characters or fewer.`;
    if (!last) return "Last name is required.";
    if (last.length > MAX_NAME) return `Last name must be ${MAX_NAME} characters or fewer.`;
    return null;
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setProfileNotice(null);
    const problem = validate();
    if (problem) {
      setProfileNotice({ tone: "error", text: problem });
      return;
    }
    const next = { firstName: names.firstName.trim(), lastName: names.lastName.trim() };
    const user = auth.currentUser;
    if (!user) {
      setProfileNotice({ tone: "error", text: "Your session has ended. Please log in again." });
      return;
    }

    setSaving(true);
    try {
      // 1. Backend profile is the source of truth; 2. mirror to Firebase; 3. refresh auth state.
      await bootstrapProfile({ ...next, email: user.email });
      await updateProfile(user, { displayName: `${next.firstName} ${next.lastName}`.trim() });
      setSaved(next);
      setNames(next);
      try {
        await refreshClaims();
      } catch {
        // refreshClaims signs the user out on failure; the auth listener will redirect.
      }
      setProfileNotice({ tone: "success", text: "Your name was updated." });
    } catch (error) {
      setProfileNotice({
        tone: "error",
        text: error?.apiError?.message || "We couldn’t update your name. Please try again.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetNotice(null);
    if (!email) {
      setResetNotice({ tone: "error", text: "No email address is linked to this account." });
      return;
    }
    setResetting(true);
    try {
      await sendPasswordResetEmail(auth, email);
      setResetNotice({
        tone: "success",
        text: `If a password is set for ${email}, a reset link is on its way. The link can only be used once.`,
      });
    } catch (error) {
      setResetNotice({
        tone: "error",
        text:
          error?.code === "auth/too-many-requests"
            ? "Too many attempts. Please try again later."
            : "We couldn’t send the reset email. Please try again.",
      });
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="min-h-screen bg-petcare-canvas text-petcare-heading">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 md:px-8 md:pt-12">
        <h1 className="text-3xl font-bold tracking-tight text-petcare-primary md:text-4xl">Account settings</h1>
        <p className="mt-3 text-base text-petcare-heading/70">Manage your profile and password.</p>

        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <div className="space-y-6">
            <section aria-labelledby="profile-heading" className={CARD}>
              <h2 id="profile-heading" className="text-xl font-semibold text-petcare-primary">
                Profile
              </h2>
              <p className="mt-2 text-sm text-petcare-heading/70">This is the name shown on your bookings.</p>

              <form onSubmit={handleSave} noValidate className="mt-5 space-y-5">
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="acct-first" className={labelClass}>
                      First name
                    </label>
                    <input
                      id="acct-first"
                      type="text"
                      autoComplete="given-name"
                      maxLength={MAX_NAME}
                      value={names.firstName}
                      onChange={setField("firstName")}
                      disabled={saving}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="acct-last" className={labelClass}>
                      Last name
                    </label>
                    <input
                      id="acct-last"
                      type="text"
                      autoComplete="family-name"
                      maxLength={MAX_NAME}
                      value={names.lastName}
                      onChange={setField("lastName")}
                      disabled={saving}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="acct-email" className={labelClass}>
                    Email address
                  </label>
                  <input
                    id="acct-email"
                    type="email"
                    value={email}
                    readOnly
                    aria-describedby="acct-email-help"
                    className={`${inputClass} cursor-not-allowed bg-petcare-sage/60`}
                  />
                  <p id="acct-email-help" className="mt-2 text-xs text-petcare-heading/60">
                    Your email is your sign-in and can’t be changed here.
                  </p>
                </div>

                {profileNotice && <Banner tone={profileNotice.tone}>{profileNotice.text}</Banner>}

                <button type="submit" disabled={saving || !dirty} className={`${btnPrimary} sm:w-auto sm:px-8`}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Save changes
                </button>
              </form>
            </section>

            <section aria-labelledby="security-heading" className={CARD}>
              <h2 id="security-heading" className="text-xl font-semibold text-petcare-primary">
                Password &amp; security
              </h2>
              <p className="mt-2 text-sm text-petcare-heading/70">Send a password reset link to your account email.</p>
              <p className="mt-4 break-all text-sm font-medium text-petcare-heading">{email || "—"}</p>

              {resetNotice && <Banner tone={resetNotice.tone}>{resetNotice.text}</Banner>}

              <button
                type="button"
                onClick={handleReset}
                disabled={resetting || !email}
                className={`${btnPrimary} mt-5`}
              >
                {resetting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Send Password Reset Email
              </button>
              <p className="mt-3 text-xs text-petcare-heading/60">For your security, the link can only be used once.</p>
            </section>
          </div>

          <aside aria-label="Your account" className="rounded-2xl bg-[#E6EFEA] p-6">
            <h2 className="text-xl font-semibold text-petcare-primary">
              {clinicAdmin ? "Your clinic admin account" : "Your owner account"}
            </h2>
            <p className="mt-4 break-words text-base font-semibold text-petcare-heading">{displayName}</p>
            <p className="mt-1 break-all text-sm text-petcare-heading/70">{email}</p>

            {ROLE_LABEL[role] && (
              <span className="mt-4 inline-flex rounded-full bg-white px-3 py-1.5 text-xs font-medium text-petcare-primary">
                {ROLE_LABEL[role]}
              </span>
            )}

            {clinicAdmin && (
              <div className="mt-4">
                <p className="text-xs text-petcare-heading/60">Linked clinic ID</p>
                <p className="mt-1 break-all font-mono text-sm text-petcare-heading">
                  {clinicId || "Not linked yet"}
                </p>
                {!clinicId && (
                  <Link
                    to="/admin/clinic/setup"
                    className={`mt-2 inline-block rounded text-sm font-semibold text-petcare-secondary underline ${FOCUS}`}
                  >
                    Set up your clinic
                  </Link>
                )}
              </div>
            )}

            <p className="mt-4 text-sm text-petcare-heading/70">Your settings apply across PetCare Nexus on all your devices.</p>
            <Link
              to="/help"
              className={`mt-4 block rounded-lg border border-[#E2E1D9] bg-white px-4 py-3 text-center text-sm font-semibold text-petcare-primary transition hover:bg-petcare-card ${FOCUS}`}
            >
              Help &amp; Support
            </Link>
          </aside>
        </div>
      </main>
    </div>
  );
}
