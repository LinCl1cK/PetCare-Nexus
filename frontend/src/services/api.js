import axios from "axios";
import { auth } from "./firebase";

const SESSION_EXPIRED_PATH = "/session-expired";
// Paths where a 401 is expected/handled in place and must not trigger the redirect.
const NO_REDIRECT_PATHS = ["/login", SESSION_EXPIRED_PATH];

let redirectingToExpired = false;

function hasAuthorizationHeader(config) {
  const headers = config?.headers;
  if (!headers) return false;
  // Axios 1.x exposes AxiosHeaders (with .get); plain objects are handled too.
  const value = typeof headers.get === "function" ? headers.get("Authorization") : headers.Authorization;
  return Boolean(value);
}

function shouldRedirectOn401(error) {
  if (error.response?.status !== 401) return false;
  // Only authenticated requests: a 401 on an anonymous call isn't an expired session.
  if (!hasAuthorizationHeader(error.config)) return false;
  if (typeof window === "undefined") return false;
  return !NO_REDIRECT_PATHS.includes(window.location.pathname);
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
});

api.interceptors.request.use(async (config) => {
  await auth.authStateReady();
  config.headers = config.headers || {};
  if (auth.currentUser) {
    const token = await auth.currentUser.getIdToken();
    config.headers.Authorization = `Bearer ${token}`;
  } else {
    delete config.headers.Authorization;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const data = error.response?.data;
    if (data && typeof data === "object" && data.code && data.message) {
      error.apiError = data;
    }

    if (shouldRedirectOn401(error) && !redirectingToExpired) {
      // Guard against several in-flight requests all redirecting at once.
      redirectingToExpired = true;
      window.location.replace(SESSION_EXPIRED_PATH);
    }

    return Promise.reject(error);
  }
);

export default api;
