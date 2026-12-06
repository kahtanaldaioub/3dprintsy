import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { api } from "../services/api.js";

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    localStorage.removeItem("kdprints-token");
    let active = true;
    api("/auth/me")
      .then(({ user: currentUser }) => {
        if (active) {
          setUser(currentUser);
          setIsAuthenticated(true);
        }
      })
      .catch((error) => {
        if (!active) return;
        if (error.response?.status !== 401) {
          console.error("Could not restore the current session.", error.message);
        }
        setUser(null);
        setIsAuthenticated(false);
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function signIn(result) {
    setUser(result.user);
    setIsAuthenticated(true);
  }

  async function signOut() {
    await api("/auth/logout", { method: "POST" });
    setUser(null);
    setIsAuthenticated(false);
  }

  const value = useMemo(() => ({
    api,
    isAuthenticated,
    user,
    checkingSession,
    signIn,
    signOut
  }), [isAuthenticated, user, checkingSession]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useAppContext must be used within an AppProvider.");
  return context;
}
