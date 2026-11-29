import { createContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from "firebase/auth";
import { auth, googleProvider } from "../services/firebase";
import { bootstrapProfile } from "../services/meApi";

export const AuthContext = createContext(null);

function extractErrorMessage(error) {
  if (error?.apiError?.message) return error.apiError.message;
  if (error?.code && typeof error.code === "string" && error.code.startsWith("auth/")) {
    switch (error.code) {
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return "Invalid email or password.";
      case "auth/email-already-in-use":
        return "An account with this email already exists.";
      case "auth/weak-password":
        return "Password is too weak. Use at least 6 characters.";
      case "auth/invalid-email":
        return "Please enter a valid email address.";
      case "auth/popup-closed-by-user":
        return "Sign-in popup was closed before completing.";
      case "auth/too-many-requests":
        return "Too many attempts. Please try again later.";
      case "auth/network-request-failed":
        return "Network error. Please check your connection.";
      default:
        return error.message || "Authentication failed.";
    }
  }
  return error?.message || "Something went wrong. Please try again.";
}

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [role, setRole] = useState(null);
  const [clinicId, setClinicId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const pendingFullNameRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        if (cancelled) return;
        setFirebaseUser(null);
        setProfile(null);
        setRole(null);
        setClinicId(null);
        setLoading(false);
        return;
      }

      try {
        const nameToSend = pendingFullNameRef.current || user.displayName || undefined;
        const data = await bootstrapProfile(nameToSend);

        let tokenResult = await user.getIdTokenResult();
        if (
          tokenResult.claims.role !== data.role ||
          (tokenResult.claims.clinicId ?? null) !== (data.clinicId ?? null)
        ) {
          await user.getIdToken(true);
          tokenResult = await user.getIdTokenResult();
        }

        if (cancelled) return;
        pendingFullNameRef.current = null;
        setFirebaseUser(user);
        setProfile(data);
        setRole(tokenResult.claims.role ?? data.role ?? null);
        setClinicId(tokenResult.claims.clinicId ?? data.clinicId ?? null);
        setLoading(false);
      } catch (error) {
        if (cancelled) return;
        setAuthError(extractErrorMessage(error));
        setFirebaseUser(user);
        setProfile(null);
        setRole(null);
        setClinicId(null);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const loginWithEmail = useCallback(async (email, password) => {
    setAuthError(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      return cred.user;
    } catch (error) {
      setAuthError(extractErrorMessage(error));
      throw error;
    }
  }, []);

  const registerWithEmail = useCallback(async (fullName, email, password) => {
    setAuthError(null);
    pendingFullNameRef.current = fullName || null;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (fullName) {
        await updateProfile(cred.user, { displayName: fullName });
      }
      return cred.user;
    } catch (error) {
      pendingFullNameRef.current = null;
      setAuthError(extractErrorMessage(error));
      throw error;
    }
  }, []);

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return cred.user;
    } catch (error) {
      setAuthError(extractErrorMessage(error));
      throw error;
    }
  }, []);

  const refreshClaims = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) {
      return { role: null, clinicId: null, profile: null };
    }
    try {
      const data = await bootstrapProfile();
      let tokenResult = await user.getIdTokenResult();
      if (
        tokenResult.claims.role !== data.role ||
        (tokenResult.claims.clinicId ?? null) !== (data.clinicId ?? null)
      ) {
        await user.getIdToken(true);
        tokenResult = await user.getIdTokenResult();
      }
      const nextRole = tokenResult.claims.role ?? data.role ?? null;
      const nextClinicId = tokenResult.claims.clinicId ?? data.clinicId ?? null;

      setFirebaseUser(user);
      setProfile(data);
      setRole(nextRole);
      setClinicId(nextClinicId);

      return { role: nextRole, clinicId: nextClinicId, profile: data };
    } catch (error) {
      setAuthError(extractErrorMessage(error));
      throw error;
    }
  }, []);

  const logout = useCallback(async () => {
    setAuthError(null);
    try {
      await signOut(auth);
    } catch (error) {
      setAuthError(extractErrorMessage(error));
      throw error;
    }
  }, []);

  const clearError = useCallback(() => {
    setAuthError(null);
  }, []);

  const value = useMemo(
    () => ({
      firebaseUser,
      profile,
      role,
      clinicId,
      loading,
      authError,
      loginWithEmail,
      registerWithEmail,
      loginWithGoogle,
      refreshClaims,
      logout,
      clearError,
    }),
    [
      firebaseUser,
      profile,
      role,
      clinicId,
      loading,
      authError,
      loginWithEmail,
      registerWithEmail,
      loginWithGoogle,
      refreshClaims,
      logout,
      clearError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
