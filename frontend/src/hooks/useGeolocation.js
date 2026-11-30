import { useCallback, useEffect, useRef, useState } from "react";

const OPTIONS = { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 };

/**
 * Wraps navigator.geolocation.getCurrentPosition.
 * status: 'idle' | 'loading' | 'granted' | 'denied' | 'unsupported' | 'error'
 */
export function useGeolocation() {
  const [state, setState] = useState({ coords: null, status: "idle", error: null });
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const requestLocation = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setState({
        coords: null,
        status: "unsupported",
        error: "Your browser does not support location services.",
      });
      return;
    }

    setState((prev) => ({ ...prev, status: "loading", error: null }));

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!mountedRef.current) return;
        setState({
          coords: { lat: position.coords.latitude, lng: position.coords.longitude },
          status: "granted",
          error: null,
        });
      },
      (err) => {
        if (!mountedRef.current) return;
        if (err.code === 1) {
          setState({
            coords: null,
            status: "denied",
            error: "Location permission was denied.",
          });
          return;
        }
        setState((prev) => ({
          coords: prev.coords,
          status: "error",
          error:
            err.code === 3
              ? "Finding your location took too long."
              : "Your location is currently unavailable.",
        }));
      },
      OPTIONS,
    );
  }, []);

  return { ...state, requestLocation };
}

export default useGeolocation;
