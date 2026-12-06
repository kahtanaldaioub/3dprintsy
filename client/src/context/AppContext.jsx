import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { api } from "../services/api.js";

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem("kdprints-token"));
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(Boolean(token));

  useEffect(() => {
    if (!token) {
      setCheckingSession(false);
      setUser(null);
      return undefined;
    }
    let active = true;
    setCheckingSession(true);
    api("/auth/me", token)
      .then(({ user: currentUser }) => {
        if (active) setUser(currentUser);
      })
      .catch(() => {
        if (active) {
          localStorage.removeItem("kdprints-token");
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  function signIn(result) {
    localStorage.setItem("kdprints-token", result.token);
    setUser(result.user);
    setToken(result.token);
  }

  function signOut() {
    localStorage.removeItem("kdprints-token");
    setToken(null);
    setUser(null);
  }

  const value = useMemo(() => ({
    api,
    token,
    user,
    checkingSession,
    signIn,
    signOut
  }), [token, user, checkingSession]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useAppContext must be used within an AppProvider.");
  return context;
}
