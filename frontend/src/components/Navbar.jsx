import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { ChevronDown, LogOut, Menu, PawPrint, X } from "lucide-react";
import { useAuth } from "../hooks/useAuth";

function Brand({ to = "/dashboard" }) {
  return (
    <Link to={to} className="flex items-center gap-3 text-white">
      <PawPrint className="h-5 w-5" aria-hidden="true" />
      <span className="text-lg font-semibold tracking-tight md:text-xl">PetCare Nexus</span>
    </Link>
  );
}

function ClinicsLink({ mobile = false, onClick }) {
  return (
    <NavItem to="/clinics" mobile={mobile} onClick={onClick}>
      Find a clinic
    </NavItem>
  );
}

function TriageLink({ mobile = false, onClick }) {
  return (
    <NavItem to="/triage" mobile={mobile} onClick={onClick}>
      AI tele-triage
    </NavItem>
  );
}

function PublicAction({ label, onClick, className }) {
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={className}>
        {label}
      </button>
    );
  }
  return (
    <Link to="/login" className={className}>
      {label}
    </Link>
  );
}

function NavItem({ to, children, mobile = false, onClick }) {
  return (
    <NavLink
      to={to}
      end
      onClick={onClick}
      className={({ isActive }) =>
        `rounded-lg text-sm font-medium text-white transition ${
          mobile ? "px-3 py-3" : "px-4 py-2"
        } ${isActive ? "bg-petcare-secondary/50" : "hover:bg-petcare-secondary/30"}`
      }
    >
      {children}
    </NavLink>
  );
}

function getRoleLinks(role, clinicId) {
  if (role === "CLINIC_ADMIN") {
    return [
      { to: "/admin/appointments", label: "Bookings" },
      { to: "/admin/slots", label: "Time slots" },
      clinicId
        ? { to: "/admin/clinic/settings", label: "Clinic settings" }
        : { to: "/admin/clinic/setup", label: "Clinic setup" },
    ];
  }
  const links = [
    { to: "/dashboard", label: "My dashboard" },
    { to: "/appointments", label: "My appointments" },
  ];
  if (role === "OWNER") links.push({ to: "/pets", label: "My pets" });
  return links;
}

export default function Navbar({ onLoginClick, onRegisterClick }) {
  const { firebaseUser, role, clinicId, logout } = useAuth();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handlePointerDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await logout();
    } catch {
      setSigningOut(false);
    }
  };

  const roleLinks = getRoleLinks(role, clinicId);
  const workspaceLabel = role === "CLINIC_ADMIN" ? "Clinic workspace" : "Owner workspace";
  const authPage = pathname === "/login" || (!firebaseUser && (onLoginClick || onRegisterClick));

  if (authPage) {
    return (
      <header className="bg-petcare-primary">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 md:h-20 md:px-8">
          <Brand to="/clinics" />
          <div className="ml-auto flex items-center gap-2 md:gap-4">
            <PublicAction
              label="Log in"
              onClick={onLoginClick}
              className="rounded-lg bg-petcare-card px-4 py-2 text-sm font-semibold text-petcare-primary transition hover:bg-petcare-sage md:px-5 md:py-3"
            />
            <PublicAction
              label="Register"
              onClick={onRegisterClick}
              className="rounded-lg bg-petcare-sage px-4 py-2 text-sm font-semibold text-petcare-primary transition hover:bg-petcare-card md:px-5 md:py-3"
            />
          </div>
        </div>
      </header>
    );
  }

  if (!firebaseUser) {
    return (
      <header className="bg-petcare-primary">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 md:h-20 md:px-8">
          <Brand />
          <nav className="ml-6 hidden items-center gap-6 md:ml-12 md:flex lg:ml-20">
            <ClinicsLink />
          </nav>
          <div className="ml-auto flex items-center gap-2 md:gap-4">
            <NavLink
              to="/clinics"
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm font-medium text-white transition md:hidden ${
                  isActive ? "bg-petcare-secondary/50" : "hover:bg-petcare-secondary/30"
                }`
              }
            >
              Find a clinic
            </NavLink>
            <PublicAction
              label="Log in"
              onClick={onLoginClick}
              className="rounded-lg bg-petcare-card px-4 py-2 text-sm font-semibold text-petcare-primary transition hover:bg-petcare-sage md:px-5 md:py-3"
            />
            <PublicAction
              label="Register"
              onClick={onRegisterClick}
              className="rounded-lg bg-petcare-sage px-4 py-2 text-sm font-semibold text-petcare-primary transition hover:bg-petcare-card md:px-5 md:py-3"
            />
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="relative bg-petcare-primary">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 md:h-20 md:px-8">
        <Brand />

        <nav className="ml-6 hidden items-center gap-2 md:ml-10 md:flex lg:ml-16">
          {role === "OWNER" && (
            <>
              <ClinicsLink />
              <TriageLink />
            </>
          )}
          {roleLinks.map((item) => (
            <NavItem key={item.to} to={item.to}>
              {item.label}
            </NavItem>
          ))}
        </nav>

        <div ref={menuRef} className="relative ml-auto hidden md:block">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="flex items-center gap-4 rounded-lg px-3 py-2 text-sm font-medium text-white transition hover:bg-petcare-secondary/40"
          >
            {workspaceLabel}
            <ChevronDown
              className={`h-4 w-4 transition-transform ${menuOpen ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </button>
          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 z-20 mt-2 w-56 rounded-xl border border-petcare-border bg-petcare-card p-2 shadow-lg"
            >
              <p className="truncate px-3 py-2 text-xs text-petcare-heading/60">
                {firebaseUser.email}
              </p>
              {roleLinks.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    `block rounded-lg px-3 py-2 text-sm font-medium transition ${
                      isActive
                        ? "bg-petcare-sage text-petcare-heading"
                        : "text-petcare-heading hover:bg-petcare-sage"
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <button
                type="button"
                role="menuitem"
                onClick={handleSignOut}
                disabled={signingOut}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-petcare-heading transition hover:bg-petcare-sage disabled:opacity-60"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((open) => !open)}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          className="ml-auto rounded-lg p-2 text-white transition hover:bg-petcare-secondary/40 md:hidden"
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-petcare-secondary/40 px-4 pb-4 pt-2 md:hidden">
          <div className="flex flex-col gap-1">
            {role === "OWNER" && (
              <>
                <ClinicsLink mobile onClick={() => setMobileOpen(false)} />
                <TriageLink mobile onClick={() => setMobileOpen(false)} />
              </>
            )}
            {roleLinks.map((item) => (
              <NavItem key={item.to} to={item.to} mobile onClick={() => setMobileOpen(false)}>
                {item.label}
              </NavItem>
            ))}
            <p className="mt-3 px-3 text-xs text-white/70">
              {workspaceLabel} · {firebaseUser.email}
            </p>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="flex items-center gap-2 rounded-lg px-3 py-3 text-left text-sm font-medium text-white transition hover:bg-petcare-secondary/40 disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
