import { lazy, Suspense, useEffect, useRef } from "react";
import {
  BrowserRouter,
  HashRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";
import { App as CapacitorApp } from "@capacitor/app";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Footer from "./components/Footer";
import OfflineBanner from "./components/OfflineBanner";
// Sprint 1–7 pages
const ClinicLocator = lazy(() => import("./pages/ClinicLocator"));
const Login = lazy(() => import("./pages/Login"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const MyPets = lazy(() => import("./pages/MyPets"));
const TeleTriage = lazy(() => import("./pages/TeleTriage"));
const AdminClinicSetup = lazy(() => import("./pages/AdminClinicSetup"));
const AdminClinicSettings = lazy(() => import("./pages/AdminClinicSettings"));
const AdminSlots = lazy(() => import("./pages/AdminSlots"));
const BookAppointment = lazy(() => import("./pages/BookAppointment"));
const BookingReturn = lazy(() => import("./pages/BookingReturn"));
const MyAppointments = lazy(() => import("./pages/MyAppointments"));
const AdminAppointments = lazy(() => import("./pages/AdminAppointments"));
const NotFound = lazy(() => import("./pages/NotFound"));

// Sprint 8 pages
const AccountSettings = lazy(() => import("./pages/AccountSettings"));
const HelpSupport = lazy(() => import("./pages/HelpSupport"));

const LegalPrivacy = lazy(() => import("./pages/LegalPrivacy"));
const LegalTerms = lazy(() => import("./pages/LegalTerms"));
const SessionExpired = lazy(() => import("./pages/SessionExpired"));

const OWNER = ["OWNER"];
const ADMIN = ["CLINIC_ADMIN"];
const OWNER_OR_ADMIN = ["OWNER", "CLINIC_ADMIN"];
const HANDLED_DEEPLINK_SESSION_KEY = "pcn_handled_deeplink";
const isCapacitorNative =
  typeof window !== "undefined" && Boolean(window.Capacitor?.isNativePlatform?.());
const isTauriDesktop =
  typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);
const isNativeWebView =
  typeof window !== "undefined" &&
  Boolean(window.Capacitor?.isNativePlatform?.() || window.__TAURI_INTERNALS__);

function bookingReturnPath(url) {
  try {
    const deepLink = new URL(url);
    if (deepLink.protocol !== "petcarenexus:") return null;
    const path = `/${deepLink.host}${deepLink.pathname}`;
    if (!/^\/bookings\/[^/]+\/return\/?$/.test(path)) return null;
    return `${path}${deepLink.search}`;
  } catch {
    return null;
  }
}

function NativeDeepLinkListener() {
  const navigate = useNavigate();
  const handledUrls = useRef(null);
  const currentUrlsPromise = useRef(null);

  useEffect(() => {
    if (!isCapacitorNative && !isTauriDesktop) return undefined;

    let active = true;
    let removeListener = () => {};
    const getHandledUrls = () => {
      if (handledUrls.current) return handledUrls.current;
      const urls = new Set();
      try {
        const stored = window.sessionStorage.getItem(HANDLED_DEEPLINK_SESSION_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            parsed.filter((url) => typeof url === "string").forEach((url) => urls.add(url));
          } else if (typeof parsed === "string") {
            urls.add(parsed);
          }
        }
      } catch (error) {
        console.error("Unable to read handled payment return links.", error);
      }
      handledUrls.current = urls;
      return urls;
    };

    const openReturnPath = (url) => {
      if (!active || getHandledUrls().has(url)) return;
      const path = bookingReturnPath(url);
      if (!path) return;

      const urls = getHandledUrls();
      urls.add(url);
      try {
        window.sessionStorage.setItem(HANDLED_DEEPLINK_SESSION_KEY, JSON.stringify([...urls]));
      } catch (error) {
        console.error("Unable to store handled payment return links.", error);
      }
      navigate(path, { replace: true });
    };

    const registerTauriListener = async () => {
      const { getCurrent, onOpenUrl } = await import("@tauri-apps/plugin-deep-link");
      const unlisten = await onOpenUrl((urls) => urls.forEach(openReturnPath));
      if (!active) {
        unlisten();
        return;
      }
      removeListener = unlisten;

      if (!currentUrlsPromise.current) currentUrlsPromise.current = getCurrent();
      const urls = await currentUrlsPromise.current;
      if (active) urls?.forEach(openReturnPath);
    };

    const registerCapacitorListener = async () => {
      const listener = await CapacitorApp.addListener("appUrlOpen", ({ url }) => openReturnPath(url));
      if (!active) {
        await listener.remove();
        return;
      }
      removeListener = () => {
        void listener.remove();
      };

      const launch = await CapacitorApp.getLaunchUrl();
      if (active && launch?.url) openReturnPath(launch.url);
    };

    const registerListener = isTauriDesktop ? registerTauriListener : registerCapacitorListener;
    registerListener().catch((error) => {
      console.error("Unable to initialize the native payment return listener.", error);
    });

    return () => {
      active = false;
      removeListener();
    };
  }, [navigate]);

  return null;
}

function PageFallback() {
  return (
    <div role="status" className="flex min-h-[50vh] items-center justify-center text-sm text-petcare-heading/70">
      Loading…
    </div>
  );
}

function AppRoutes() {
  return (
    <div className="min-h-screen flex flex-col">
      <OfflineBanner />
      <div className="flex-1 flex flex-col">
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<Navigate to="/clinics" replace />} />
            <Route path="/clinics" element={<ProtectedRoute><ClinicLocator /></ProtectedRoute>} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Login />} />

            {/* Pet owner */}
            <Route path="/dashboard" element={<ProtectedRoute allowedRoles={OWNER}><Dashboard /></ProtectedRoute>} />
            <Route path="/pets" element={<ProtectedRoute allowedRoles={OWNER}><MyPets /></ProtectedRoute>} />
            <Route path="/triage" element={<ProtectedRoute allowedRoles={OWNER}><TeleTriage /></ProtectedRoute>} />
            <Route path="/book/:clinicId" element={<ProtectedRoute allowedRoles={OWNER}><BookAppointment /></ProtectedRoute>} />
            <Route path="/bookings/:bookingId/return" element={<BookingReturn />} />
            <Route path="/appointments" element={<ProtectedRoute allowedRoles={OWNER}><MyAppointments /></ProtectedRoute>} />

            {/* Clinic admin */}
            <Route path="/admin/clinic/setup" element={<ProtectedRoute allowedRoles={ADMIN}><AdminClinicSetup /></ProtectedRoute>} />
            <Route path="/admin/clinic/settings" element={<ProtectedRoute allowedRoles={ADMIN}><AdminClinicSettings /></ProtectedRoute>} />
            <Route path="/admin/slots" element={<ProtectedRoute allowedRoles={ADMIN}><AdminSlots /></ProtectedRoute>} />
            <Route path="/admin/appointments" element={<ProtectedRoute allowedRoles={ADMIN}><AdminAppointments /></ProtectedRoute>} />

            {/* Sprint 8 */}
            <Route path="/account" element={<ProtectedRoute allowedRoles={OWNER_OR_ADMIN}><AccountSettings /></ProtectedRoute>} />
            <Route path="/help" element={<HelpSupport />} />
            <Route path="/privacy" element={<LegalPrivacy />} />
            <Route path="/terms" element={<LegalTerms />} />
            <Route path="/session-expired" element={<SessionExpired />} />

            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </div>
      <Footer />
    </div>
  );
}

export default function App() {
  const Router = isNativeWebView ? HashRouter : BrowserRouter;

  return (
    <Router>
      <AuthProvider>
        <NativeDeepLinkListener />
        <AppRoutes />
      </AuthProvider>
    </Router>
  );
}
