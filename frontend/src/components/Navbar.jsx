import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, LogOut, Menu, X } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import lightBrandLogo from "../assets/light-brand-logo.svg";

const PIN_OFFSET = 64; // header is always shown within this many px of the page top
const SCROLL_DELTA = 6; // ignore tiny scroll jitters
const TAGLINE = "Care nearby. Peace of mind.";

const FOCUS_LIGHT =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-petcare-primary";
const FOCUS_DARK =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-petcare-primary";

const ACCOUNT_ITEMS = [
  { to: "/account", label: "Account settings" },
  { to: "/help", label: "Help & support" },
];

const ROLE_BADGE = {
  OWNER: "Pet Owner",
  CLINIC_ADMIN: "Clinic Admin",
};

const PUBLIC_COMPACT_HEADER_PATHS = new Set([
  "/login",
  "/register",
  "/privacy",
  "/terms",
]);

/**
 * Scroll-direction auto-hide. Returns [isVisible, setIsVisible].
 * The scroll listener is passive and throttled to one update per animation frame.
 */
function useAutoHide(pinned) {
  const [isVisible, setIsVisible] = useState(true);
  const lastScrollY = useRef(0);
  const pinnedRef = useRef(pinned);

  useEffect(() => {
    pinnedRef.current = pinned;
  }, [pinned]);

  useEffect(() => {
    lastScrollY.current = window.scrollY;
    let frame = 0;

    const update = () => {
      frame = 0;
      const currentY = Math.max(window.scrollY, 0);
      const lastY = lastScrollY.current;

      if (pinnedRef.current || currentY <= PIN_OFFSET) {
        setIsVisible(true);
        lastScrollY.current = currentY;
      } else if (currentY > lastY + SCROLL_DELTA) {
        setIsVisible(false);
        lastScrollY.current = currentY;
      } else if (currentY < lastY - SCROLL_DELTA) {
        setIsVisible(true);
        lastScrollY.current = currentY;
      }
    };

    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return [isVisible, setIsVisible];
}

/** Where the brand mark leads for the current visitor. */
function getBrandTarget(firebaseUser, role, clinicId) {
  if (!firebaseUser) return "/clinics";
  if (role === "CLINIC_ADMIN") return clinicId ? "/admin/appointments" : "/admin/clinic/setup";
  return "/dashboard";
}

/** Compact public headers use a static brand mark with no clinic navigation. */
function Brand({ to, isStatic = false }) {
  const content = (
    <img
      src={lightBrandLogo}
      alt="PetCare Nexus"
      className="h-9 w-auto shrink-0 object-contain sm:h-10"
    />
  );
  if (isStatic) {
    return <div className="flex items-center gap-3 rounded-lg text-white">{content}</div>;
  }
  return (
    <Link to={to} className={`flex items-center gap-3 rounded-lg text-white ${FOCUS_LIGHT}`}>
      {content}
    </Link>
  );
}

function NavItem({ to, children, mobile = false, onClick, clinicAdmin = false }) {
  return (
    <NavLink
      to={to}
      end
      onClick={onClick}
      className={({ isActive }) =>
        `rounded-lg text-sm font-medium text-white transition ${FOCUS_LIGHT} ${
          mobile ? "px-3 py-3" : "px-4 py-2"
        } ${
          isActive
            ? clinicAdmin
              ? "bg-white/15 text-white font-medium"
              : "bg-petcare-secondary/50"
            : "hover:bg-petcare-secondary/30"
        }`
      }
    >
      {children}
    </NavLink>
  );
}

function PublicAction({ label, to, onClick, className }) {
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={className}>
        {label}
      </button>
    );
  }
  return (
    <Link to={to} className={className}>
      {label}
    </Link>
  );
}

const LOGIN_CLASS = `rounded-lg bg-petcare-card px-4 py-2 text-sm font-semibold text-petcare-primary transition hover:bg-petcare-sage md:px-5 md:py-3 ${FOCUS_LIGHT}`;
const REGISTER_CLASS = `rounded-lg bg-petcare-sage px-4 py-2 text-sm font-semibold text-petcare-primary transition hover:bg-petcare-card md:px-5 md:py-3 ${FOCUS_LIGHT}`;

/* ---------- top-bar links (desktop) ---------- */

function getTopBarLinks(role, clinicId) {
  if (role === "CLINIC_ADMIN") {
    return [
      { to: "/admin/appointments", label: "Bookings" },
      { to: "/admin/slots", label: "Time slots" },
      clinicId
        ? { to: "/admin/clinic/settings", label: "Clinic settings" }
        : { to: "/admin/clinic/setup", label: "Clinic setup" },
    ];
  }
  if (role === "OWNER") {
    return [
      { to: "/clinics", label: "Find a clinic" },
      { to: "/triage", label: "AI tele-triage" },
      { to: "/dashboard", label: "My dashboard" },
      { to: "/appointments", label: "My appointments" },
      { to: "/pets", label: "My pets" },
    ];
  }
  return [{ to: "/dashboard", label: "My dashboard" }];
}

/* ---------- workspace menu (shared by OWNER and CLINIC_ADMIN) ---------- */

function getWorkspaceItems(role) {
  if (role === "CLINIC_ADMIN") {
    return ACCOUNT_ITEMS;
  }
  if (role === "OWNER") {
    return [
      { to: "/dashboard", label: "My dashboard" },
      { to: "/clinics", label: "Find a clinic" },
      { to: "/triage", label: "AI tele-triage" },
      { to: "/appointments", label: "My appointments" },
      { to: "/pets", label: "My pets" },
      ...ACCOUNT_ITEMS,
    ];
  }
  return ACCOUNT_ITEMS;
}

function Divider() {
  return <div role="separator" className="my-2 h-px bg-[#E2E1D9]" />;
}

function WorkspaceIdentity({ name, email, role, clinicName }) {
  const badge = ROLE_BADGE[role];
  return (
    <div className="px-2 py-1">
      <p className="truncate text-lg font-semibold text-[#164A41]">{name}</p>
      <p className="mt-1 truncate text-xs text-[#164A41]/60">{email}</p>
      {badge && (
        <span className="mt-3 inline-flex rounded-full bg-[#E6EFEA] px-3 py-1.5 text-xs font-medium text-[#164A41]">
          {badge}
        </span>
      )}
      {role === "CLINIC_ADMIN" && clinicName && (
        <p className="mt-3 truncate text-sm font-semibold text-[#164A41]">{clinicName}</p>
      )}
    </div>
  );
}

function WorkspaceLink({ to, label, onNavigate, menuitem = false }) {
  return (
    <NavLink
      to={to}
      end
      role={menuitem ? "menuitem" : undefined}
      onClick={onNavigate}
      className={({ isActive }) =>
        `block rounded-lg px-3 py-2.5 text-sm transition ${FOCUS_DARK} ${
          isActive
            ? "bg-[#E6EFEA] font-medium text-[#164A41]"
            : "text-[#164A41] hover:bg-[#E6EFEA]/60"
        }`
      }
    >
      {label}
    </NavLink>
  );
}

function LogoutButton({ onClick, disabled, menuitem = false }) {
  return (
    <button
      type="button"
      role={menuitem ? "menuitem" : undefined}
      onClick={onClick}
      disabled={disabled}
      className={`flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-red-700 transition hover:bg-red-50 disabled:opacity-60 ${FOCUS_DARK}`}
    >
      <LogOut className="h-4 w-4" aria-hidden="true" />
      Log out
    </button>
  );
}

function trapTab(event, container) {
  if (event.key !== "Tab") return;
  const items = container?.querySelectorAll("a[href], button:not([disabled])");
  if (!items?.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

export default function Navbar({ onLoginClick, onRegisterClick }) {
  const { firebaseUser, role, clinicId, clinicName, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [prevPath, setPrevPath] = useState(pathname);
  const menuRef = useRef(null);
  const triggerRef = useRef(null);
  const mobileMenuRef = useRef(null);
  const mobileTriggerRef = useRef(null);

  const onLoginPage = pathname === "/login";
  const pinned = onLoginPage || mobileOpen || menuOpen;
  const [isVisible, setIsVisible] = useAutoHide(pinned);

  // On navigation: close menus and reveal the header (state adjusted during render, not in an effect).
  if (prevPath !== pathname) {
    setPrevPath(pathname);
    setMenuOpen(false);
    setMobileOpen(false);
    setIsVisible(true);
  }

  // Close the workspace dropdown on outside click.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const handlePointerDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [menuOpen]);

  // Escape closes whichever menu is open (and returns focus to its trigger).
  useEffect(() => {
    if (!menuOpen && !mobileOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        if (menuOpen) triggerRef.current?.focus();
        if (mobileOpen) mobileTriggerRef.current?.focus();
        setMenuOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen, mobileOpen]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    mobileMenuRef.current?.querySelector("a[href], button:not([disabled])")?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch {
      setSigningOut(false);
    }
  };

  const topBarLinks = getTopBarLinks(role, clinicId);
  const workspaceItems = getWorkspaceItems(role);
  const mobileWorkspaceItems =
    role === "CLINIC_ADMIN" ? [...getTopBarLinks(role, clinicId), ...workspaceItems] : workspaceItems;
  const workspaceLabel = role === "CLINIC_ADMIN" ? "Clinic workspace" : "Owner workspace";
  const compactPublicPage = PUBLIC_COMPACT_HEADER_PATHS.has(pathname);
  const authPage =
    onLoginPage ||
    (!firebaseUser &&
      (compactPublicPage || onLoginClick || onRegisterClick));
  const closeMobileMenu = () => {
    setMobileOpen(false);
    mobileTriggerRef.current?.focus();
  };

  const headerClass = `sticky top-0 z-40 bg-petcare-primary transition-transform duration-200 ease-out ${
    pinned || isVisible ? "translate-y-0" : "-translate-y-full"
  }`;

  if (authPage) {
    return (
      <header className={headerClass}>
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 md:h-20 md:px-8">
          {/* /login: static brand mark. */}
          <Brand to="/clinics" isStatic={onLoginPage || compactPublicPage} />
          <div className="ml-auto flex items-center gap-2 md:gap-4">
            <PublicAction label="Log in" to="/login" onClick={onLoginClick} className={LOGIN_CLASS} />
            <PublicAction
              label="Register"
              to="/register?role=owner"
              onClick={onRegisterClick}
              className={REGISTER_CLASS}
            />
          </div>
        </div>
      </header>
    );
  }

  if (!firebaseUser) {
    return (
      <header className={headerClass}>
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 md:h-20 md:px-8">
          <Brand to="/clinics" />
          <nav className="ml-6 hidden items-center gap-6 md:ml-12 md:flex lg:ml-20" aria-label="Primary">
            <NavItem to="/clinics">Find a clinic</NavItem>
          </nav>
          <div className="ml-auto hidden items-center gap-2 md:flex md:gap-4">
            <PublicAction label="Log in" to="/login" onClick={onLoginClick} className={LOGIN_CLASS} />
            <PublicAction
              label="Register"
              to="/register?role=owner"
              onClick={onRegisterClick}
              className={REGISTER_CLASS}
            />
          </div>
          <button
            ref={mobileTriggerRef}
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            aria-controls="public-mobile-menu"
            className={`ml-auto rounded-lg p-2 text-white transition hover:bg-petcare-secondary/40 md:hidden ${FOCUS_LIGHT}`}
          >
            {mobileOpen ? <X className="h-6 w-6" aria-hidden="true" /> : <Menu className="h-6 w-6" aria-hidden="true" />}
          </button>
        </div>
        {mobileOpen &&
          createPortal(
            <div className="fixed inset-0 z-50 md:hidden">
              <button
                type="button"
                aria-label="Close menu"
                onClick={closeMobileMenu}
                className="absolute inset-0 bg-black/50"
              />
              <aside
                id="public-mobile-menu"
                ref={mobileMenuRef}
                role="dialog"
                aria-modal="true"
                aria-label="Public navigation"
                onKeyDown={(event) => trapTab(event, mobileMenuRef.current)}
                className="absolute inset-y-0 right-0 flex w-[calc(100vw-2rem)] max-w-sm flex-col overflow-y-auto bg-petcare-primary px-4 pb-4 pt-4 shadow-xl"
              >
                <div className="mb-3 flex items-center justify-between gap-3">
                  <Brand to="/clinics" />
                  <button
                    type="button"
                    onClick={closeMobileMenu}
                    aria-label="Close menu"
                    className={`rounded-lg p-2 text-white transition hover:bg-petcare-secondary/40 ${FOCUS_LIGHT}`}
                  >
                    <X className="h-6 w-6" aria-hidden="true" />
                  </button>
                </div>
                <nav className="flex flex-col gap-2" aria-label="Mobile">
                  <NavItem to="/clinics" mobile onClick={closeMobileMenu}>
                    Find a clinic
                  </NavItem>
                  <PublicAction label="Log in" to="/login" className={`flex justify-center ${LOGIN_CLASS}`} />
                  <PublicAction
                    label="Register"
                    to="/register?role=owner"
                    className={`flex justify-center ${REGISTER_CLASS}`}
                  />
                </nav>
              </aside>
            </div>,
            document.body,
          )}
      </header>
    );
  }

  const displayName =
    firebaseUser.displayName?.trim() || firebaseUser.email?.split("@")[0] || "Your account";

  return (
    <header className={headerClass}>
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 md:h-20 md:px-8">
        <Brand to={getBrandTarget(firebaseUser, role, clinicId)} />

        <nav className="ml-6 hidden items-center gap-2 md:ml-10 md:flex lg:ml-16" aria-label="Primary">
          {topBarLinks.map((item) => (
            <NavItem key={item.to} to={item.to} clinicAdmin={role === "CLINIC_ADMIN"}>
              {item.label}
            </NavItem>
          ))}
        </nav>

        {/* Workspace dropdown: identical structure for OWNER and CLINIC_ADMIN. */}
        <div ref={menuRef} className="relative ml-auto hidden md:block">
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-controls="user-menu"
            className={`flex items-center gap-4 rounded-lg px-3 py-2 text-sm font-medium text-white transition hover:bg-petcare-secondary/40 ${FOCUS_LIGHT}`}
          >
            {workspaceLabel}
            <ChevronDown
              className={`h-4 w-4 transition-transform ${menuOpen ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </button>
          {menuOpen && (
            <div
              id="user-menu"
              className="absolute right-0 z-20 mt-2 w-72 rounded-xl border border-[#E2E1D9] bg-white p-3 shadow-lg"
            >
              <WorkspaceIdentity name={displayName} email={firebaseUser.email} role={role} clinicName={clinicName} />
              <Divider />
              <div role="menu" aria-label={workspaceLabel} className="flex flex-col gap-0.5">
                {workspaceItems.map((item) => (
                  <WorkspaceLink
                    key={item.to}
                    to={item.to}
                    label={item.label}
                    menuitem
                    onNavigate={() => setMenuOpen(false)}
                  />
                ))}
                <Divider />
                <LogoutButton menuitem onClick={handleSignOut} disabled={signingOut} />
              </div>
            </div>
          )}
        </div>

        <button
          ref={mobileTriggerRef}
          type="button"
          onClick={() => setMobileOpen((open) => !open)}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          aria-controls="mobile-menu"
          className={`ml-auto rounded-lg p-2 text-white transition hover:bg-petcare-secondary/40 md:hidden ${FOCUS_LIGHT}`}
        >
          {mobileOpen ? <X className="h-6 w-6" aria-hidden="true" /> : <Menu className="h-6 w-6" aria-hidden="true" />}
        </button>
      </div>

      {mobileOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 md:hidden">
            <button
              type="button"
              aria-label="Close menu"
              onClick={closeMobileMenu}
              className="absolute inset-0 bg-black/50"
              tabIndex={-1}
            />
            <aside
              id="mobile-menu"
              ref={mobileMenuRef}
              role="dialog"
              aria-modal="true"
              aria-label={workspaceLabel}
              onKeyDown={(event) => trapTab(event, mobileMenuRef.current)}
              className="absolute inset-y-0 right-0 flex w-[calc(100vw-3.5rem)] max-w-sm flex-col overflow-y-auto bg-white px-5 pb-6 pt-5 shadow-xl"
            >
              <div className="flex items-center justify-between gap-3 pb-3">
                <p className="text-lg font-semibold text-[#164A41]">{workspaceLabel}</p>
                <button
                  type="button"
                  onClick={closeMobileMenu}
                  aria-label="Close menu"
                  className={`rounded-lg p-2 text-[#164A41] transition hover:bg-[#E6EFEA] ${FOCUS_DARK}`}
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <Divider />
              <WorkspaceIdentity name={displayName} email={firebaseUser.email} role={role} clinicName={clinicName} />
              <Divider />
              <nav className="flex flex-col gap-0.5" aria-label="Mobile">
                {mobileWorkspaceItems.map((item) => (
                  <WorkspaceLink key={item.to} to={item.to} label={item.label} onNavigate={closeMobileMenu} />
                ))}
              </nav>
              <Divider />
              <LogoutButton onClick={handleSignOut} disabled={signingOut} />
              <p className="mt-4 px-3 text-xs text-[#164A41]/60">{TAGLINE}</p>
            </aside>
          </div>,
          document.body,
        )}
    </header>
  );
}
