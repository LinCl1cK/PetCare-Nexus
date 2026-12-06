import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

/* -------------------------------------------------------------------------- */
/* Routes — single place to fix if any path differs from App.jsx              */
/* -------------------------------------------------------------------------- */
const ROUTES = {
  help: "/help",
  privacy: "/privacy",
  terms: "/terms",
  // public
  clinics: "/clinics",
  triage: "/triage",
  login: "/login",
  registerOwner: "/register?role=owner",
  registerClinic: "/register?role=clinic",
  // pet owner
  ownerDashboard: "/dashboard",
  ownerClinics: "/clinics",
  ownerAppointments: "/appointments",
  ownerPets: "/pets",
  ownerTriageHistory: "/triage",
  ownerAccount: "/account",
  // clinic admin
  clinicAppointments: "/admin/appointments",
  clinicSlots: "/admin/slots",
  clinicSettings: "/admin/clinic/settings",
};

const ROLES = {
  clinicAdmin: "CLINIC_ADMIN",
  petOwner: "OWNER",
};

const LEGAL_LINKS = [
  { to: ROUTES.privacy, label: "Privacy Policy" },
  { to: ROUTES.terms, label: "Terms of Service" },
];

const focusRing =
  "rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2F7D5B]";

/* -------------------------------------------------------------------------- */
/* Shared bits                                                                */
/* -------------------------------------------------------------------------- */
function PawIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <ellipse cx="5.2" cy="11" rx="2" ry="2.6" />
      <ellipse cx="9.2" cy="6.4" rx="2.1" ry="2.8" />
      <ellipse cx="14.8" cy="6.4" rx="2.1" ry="2.8" />
      <ellipse cx="18.8" cy="11" rx="2" ry="2.6" />
      <path d="M12 11.2c-3.1 0-6 3.3-6 6 0 1.9 1.4 2.9 3 2.9 1 0 1.9-.5 3-.5s2 .5 3 .5c1.6 0 3-1 3-2.9 0-2.7-2.9-6-6-6z" />
    </svg>
  );
}

function LegalBar({ tone }) {
  const isDark = tone === "dark";
  return (
    <div
      className={`border-t pt-5 ${
        isDark ? "border-white/20" : "border-[#DCDFD6]"
      }`}
    >
      {/* Mobile: legal links on top, copyright below. Desktop: copyright left, legal right. */}
      <div className="flex flex-col gap-3 md:flex-row-reverse md:items-center md:justify-between">
        <nav aria-label="Legal">
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {LEGAL_LINKS.map((link) => (
              <li key={link.to}>
                <Link
                  to={link.to}
                  className={`text-sm font-medium transition hover:underline ${focusRing} ${
                    isDark
                      ? "text-white focus-visible:ring-offset-[#144536]"
                      : "text-[#144536] focus-visible:ring-offset-[#F5F6F2]"
                  }`}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className={`text-sm ${isDark ? "text-white/70" : "text-[#144536]/60"}`}>
          © 2026 PetCare Nexus
        </p>
      </div>
    </div>
  );
}

function LightLink({ to, children, className = "" }) {
  return (
    <Link
      to={to}
      className={`text-sm font-medium text-[#144536] transition hover:underline focus-visible:ring-offset-[#F5F6F2] ${focusRing} ${className}`}
    >
      {children}
    </Link>
  );
}

function LightLogoBadge() {
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#144536] text-white">
      <PawIcon className="h-4 w-4" />
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Clinic admin                                                               */
/* -------------------------------------------------------------------------- */
function ClinicAdminFooter() {
  return (
    <footer className="border-t border-[#CFE0D6] bg-[#F5F6F2]">
      <div className="mx-auto max-w-7xl px-4 py-5 md:px-8">
        {/* Top row */}
        <div className="flex items-start justify-between gap-4 md:items-center">
          <div className="flex flex-col md:flex-row md:items-center md:gap-3">
            <div className="flex items-center gap-2">
              <LightLogoBadge />
              <span className="text-sm font-semibold text-[#144536]">
                PetCare Nexus
              </span>
            </div>
            <span className="mt-1 text-sm text-[#144536]/60 md:mt-0">
              Clinic workspace
            </span>
          </div>

          {/* Mobile only: Help sits top-right */}
          <LightLink to={ROUTES.help} className="font-semibold md:hidden">
            Help &amp; support
          </LightLink>

          {/* Desktop: all four links on the right */}
          <nav aria-label="Clinic" className="hidden md:block">
            <ul className="flex items-center gap-7">
              <li><LightLink to={ROUTES.clinicAppointments}>Appointments</LightLink></li>
              <li><LightLink to={ROUTES.clinicSlots}>Slot manager</LightLink></li>
              <li><LightLink to={ROUTES.clinicSettings}>Clinic settings</LightLink></li>
              <li><LightLink to={ROUTES.help} className="font-semibold">Help &amp; support</LightLink></li>
            </ul>
          </nav>
        </div>

        {/* Mobile: three links in a row */}
        <nav aria-label="Clinic" className="mt-4 md:hidden">
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            <li><LightLink to={ROUTES.clinicAppointments}>Appointments</LightLink></li>
            <li><LightLink to={ROUTES.clinicSlots}>Slot manager</LightLink></li>
            <li><LightLink to={ROUTES.clinicSettings}>Clinic settings</LightLink></li>
          </ul>
        </nav>

        <div className="mt-4">
          <LegalBar tone="light" />
        </div>
      </div>
    </footer>
  );
}

/* -------------------------------------------------------------------------- */
/* Pet owner                                                                  */
/* -------------------------------------------------------------------------- */
function OwnerColumn({ title, links }) {
  return (
    <div>
      <h2 className="text-sm font-bold text-[#144536]">{title}</h2>
      <ul className="mt-3 space-y-2.5">
        {links.map((l) => (
          <li key={l.label}>
            <LightLink to={l.to} className="font-normal">
              {l.label}
            </LightLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PetOwnerFooter() {
  return (
    <footer className="bg-[#EDF3EE] border-t border-[#CFE0D6]">
      <div className="mx-auto max-w-7xl px-4 py-8 md:px-8">
        <div className="flex flex-col gap-6 md:flex-row md:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#144536] text-white">
                <PawIcon className="h-[18px] w-[18px]" />
              </span>
              <span className="text-xl font-semibold text-[#144536]">
                PetCare Nexus
              </span>
            </div>
            <p className="mt-2 text-sm text-[#144536]/60">Owner workspace</p>
          </div>

          <nav
            aria-label="Pet owner"
            className="grid grid-cols-2 gap-x-8 md:gap-x-20 md:pr-0 lg:mr-0 md:mr-0"
          >
            <OwnerColumn
              title="My pet care"
              links={[
                { to: ROUTES.ownerDashboard, label: "Dashboard" },
                { to: ROUTES.ownerClinics, label: "Find a clinic" },
                { to: ROUTES.ownerAppointments, label: "My Appointments" },
                { to: ROUTES.ownerPets, label: "My Pets" },
                { to: ROUTES.ownerTriageHistory, label: "Triage history" },
              ]}
            />
            <OwnerColumn
              title="Account & help"
              links={[
                { to: ROUTES.ownerAccount, label: "Account settings" },
                { to: ROUTES.help, label: "Help & Support" },
              ]}
            />
          </nav>
        </div>

        <div className="mt-8">
          <LegalBar tone="light" />
        </div>
      </div>
    </footer>
  );
}

/* -------------------------------------------------------------------------- */
/* Public (logged out)                                                        */
/* -------------------------------------------------------------------------- */
function DarkColumn({ title, links }) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-white">{title}</h2>
      <ul className="mt-3 space-y-2.5">
        {links.map((l) => (
          <li key={l.label}>
            <Link
              to={l.to}
              className={`text-sm text-white/85 transition hover:text-white hover:underline focus-visible:ring-offset-[#144536] ${focusRing}`}
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PublicFooter() {
  return (
    <footer className="bg-[#144536] text-white">
      <div className="mx-auto max-w-7xl px-4 py-8 md:px-8">
        <div className="grid gap-8 md:grid-cols-[1.6fr_1fr_1fr] lg:grid-cols-[1.4fr_1fr_1fr_1.3fr] lg:gap-10">
          {/* Brand */}
          <div className="md:col-span-3 lg:col-span-1">
            <div className="flex items-center gap-2.5">
              <PawIcon className="h-5 w-5 text-white" />
              <span className="text-xl font-semibold">PetCare Nexus</span>
            </div>
            <p className="mt-3 text-sm text-white/80">
              Find trusted veterinary care near you.
            </p>
          </div>

          <nav
            aria-label="Explore"
            className="grid grid-cols-2 gap-8 md:col-span-3 md:grid-cols-subgrid lg:col-span-2 lg:grid-cols-subgrid"
          >
            <DarkColumn
              title="Find care"
              links={[
                { to: ROUTES.clinics, label: "Find a clinic" },
                { to: ROUTES.triage, label: "AI tele-triage" },
              ]}
            />
            <DarkColumn
              title="Get started"
              links={[
                { to: ROUTES.login, label: "Log in" },
                { to: ROUTES.registerOwner, label: "Create an account" },
                { to: ROUTES.registerClinic, label: "Register your clinic" },
              ]}
            />
          </nav>

          {/* Emergency card */}
          <aside
            aria-labelledby="emergency-heading"
            className="rounded-xl border border-white/25 bg-white/10 p-4 md:col-span-3 lg:col-span-1"
          >
            <h2 id="emergency-heading" className="text-base font-semibold">
              Pet emergency?
            </h2>
            <p className="mt-2 text-sm text-white/80">
              Call the nearest emergency veterinary clinic directly.
            </p>
            <Link
              to={ROUTES.clinics}
              className={`mt-4 inline-flex items-center gap-2 text-sm font-semibold text-white hover:underline focus-visible:ring-offset-[#144536] ${focusRing}`}
            >
              Find an emergency clinic
              <span aria-hidden="true">→</span>
            </Link>
          </aside>
        </div>

        <div className="mt-8">
          <LegalBar tone="dark" />
        </div>
      </div>
    </footer>
  );
}

/* -------------------------------------------------------------------------- */
/* Entry point                                                                */
/* -------------------------------------------------------------------------- */
/** Global role-aware footer. */
export default function Footer() {
  const { firebaseUser, role, loading } = useAuth();

  if (!firebaseUser) return <PublicFooter />;
  if (loading) return null;
  if (role === ROLES.clinicAdmin) return <ClinicAdminFooter />;
  if (role === ROLES.petOwner) return <PetOwnerFooter />;
  return null;
}
