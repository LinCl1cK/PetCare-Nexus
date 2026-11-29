import { useContext } from "react";
import { AuthContext } from "../context/AuthContextValue";

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === null || context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
