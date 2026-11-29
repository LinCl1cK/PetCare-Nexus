import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { claimClinicAdmin } from "../services/adminClinicApi";
import { AuthContext } from "./AuthContextValue";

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

function splitDisplayName(displayName) {
  const [firstName = "", ...lastNameParts] = (displayName || "").trim().split(/\s+/);
  return { firstName, lastName: lastNameParts.join(" ") };
}

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [role, setRole] = useState(null);
  const [clinicId, setClinicId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const pendingNamesRef = useRef(null);
  const profileSyncsRef = useRef(new Map());
  const isRegisteringRef = useRef(false);

  const clearAuthenticatedState = useCallback(() => {
    setFirebaseUser(null);
    setProfile(null);
    setRole(null);
    setClinicId(null);
    setLoading(false);
  }, []);

  const signOutAfterFailure = useCallback(
    async (error) => {
      try {
        await signOut(auth);
      } catch (signOutError) {
        setAuthError(
          `${extractErrorMessage(error)} Sign-out also failed: ${extractErrorMessage(signOutError)}`
        );
      } finally {
        pendingNamesRef.current = null;
        profileSyncsRef.current.clear();
        clearAuthenticatedState();
      }
      setAuthError((current) => current || extractErrorMessage(error));
    },
    [clearAuthenticatedState]
  );

  const syncUserProfile = useCallback((user) => {
    const pending = profileSyncsRef.current.get(user.uid);
    if (pending) return pending;

    const sync = (async () => {
      const names = pendingNamesRef.current || splitDisplayName(user.displayName);
      const data = await bootstrapProfile({
        firstName: names.firstName,
        lastName: names.lastName,
        email: user.email,
      });
      let tokenResult = await user.getIdTokenResult();
      if (
        tokenResult.claims.role !== data.role ||
        (tokenResult.claims.clinicId ?? null) !== (data.clinicId ?? null)
      ) {
        await user.getIdToken(true);
        tokenResult = await user.getIdTokenResult();
      }

      if (auth.currentUser?.uid !== user.uid) return null;
      pendingNamesRef.current = null;
      setFirebaseUser(user);
      setProfile(data);
      setRole(tokenResult.claims.role ?? data.role ?? null);
      setClinicId(tokenResult.claims.clinicId ?? data.clinicId ?? null);
      setAuthError(null);
      setLoading(false);
      return { data, role: tokenResult.claims.role ?? data.role ?? null };
    })();

    profileSyncsRef.current.set(user.uid, sync);
    return sync.finally(() => {
      if (profileSyncsRef.current.get(user.uid) === sync) {
        profileSyncsRef.current.delete(user.uid);
      }
    });
  }, []);

  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (isRegisteringRef.current) return;
      if (!user) {
        pendingNamesRef.current = null;
        if (active) clearAuthenticatedState();
        return;
      }

      setLoading(true);
      try {
        await syncUserProfile(user);
      } catch (error) {
        if (!active || auth.currentUser?.uid !== user.uid) return;
        await signOutAfterFailure(error);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [clearAuthenticatedState, signOutAfterFailure, syncUserProfile]);

  const loginWithEmail = useCallback(async (email, password) => {
    setAuthError(null);
    setLoading(true);
    let user = null;
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      user = cred.user;
      const result = await syncUserProfile(user);
      if (!result) throw new Error("Authentication ended before profile sync completed.");
      return user;
    } catch (error) {
      if (user && auth.currentUser?.uid === user.uid) {
        await signOutAfterFailure(error);
      } else {
        setAuthError(extractErrorMessage(error));
        setLoading(false);
      }
      throw error;
    }
  }, [signOutAfterFailure, syncUserProfile]);

  const registerWithEmail = useCallback(
    async (firstName, lastName, email, password, inviteCode = null) => {
      setAuthError(null);
      isRegisteringRef.current = true;
      setLoading(true);
      let registrationError = null;
      let signOutError = null;
      let result = null;

      try {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        const names = {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
        };
        await updateProfile(cred.user, {
          displayName: `${names.firstName} ${names.lastName}`.trim(),
        });
        await bootstrapProfile({ firstName: names.firstName, lastName: names.lastName, email });
        if (inviteCode) await claimClinicAdmin(inviteCode);
        result = { email };
      } catch (error) {
        registrationError = error;
      } finally {
        try {
          await signOut(auth);
        } catch (error) {
          signOutError = error;
        } finally {
          pendingNamesRef.current = null;
          profileSyncsRef.current.clear();
          setFirebaseUser(null);
          setProfile(null);
          setRole(null);
          setClinicId(null);
          setLoading(false);
          isRegisteringRef.current = false;
        }
      }

      if (registrationError || signOutError) {
        const error = registrationError || signOutError;
        const message = extractErrorMessage(error);
        setAuthError(
          signOutError && registrationError
            ? `${message} Sign-out also failed: ${extractErrorMessage(signOutError)}`
            : message
        );
        throw error;
      }

      return result;
    },
    []
  );

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);
    setLoading(true);
    let user = null;
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      user = cred.user;
      const result = await syncUserProfile(user);
      if (!result) throw new Error("Authentication ended before profile sync completed.");
      return user;
    } catch (error) {
      if (user && auth.currentUser?.uid === user.uid) {
        await signOutAfterFailure(error);
      } else {
        setAuthError(extractErrorMessage(error));
        setLoading(false);
      }
      throw error;
    }
  }, [signOutAfterFailure, syncUserProfile]);

  const refreshClaims = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) {
      return { role: null, clinicId: null, profile: null };
    }
    try {
      const result = await syncUserProfile(user);
      if (!result) throw new Error("Authentication ended before profile sync completed.");
      return {
        role: result.role,
        clinicId: result.data.clinicId ?? null,
        profile: result.data,
      };
    } catch (error) {
      if (auth.currentUser?.uid === user.uid) await signOutAfterFailure(error);
      throw error;
    }
  }, [signOutAfterFailure, syncUserProfile]);

  const logout = useCallback(async () => {
    setAuthError(null);
    try {
      await signOut(auth);
    } catch (error) {
      setAuthError(extractErrorMessage(error));
      throw error;
    } finally {
      pendingNamesRef.current = null;
      profileSyncsRef.current.clear();
      clearAuthenticatedState();
    }
  }, [clearAuthenticatedState]);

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
