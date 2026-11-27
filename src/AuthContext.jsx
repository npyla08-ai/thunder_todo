import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getToken, setToken } from "./api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // restore the session on page load
  useEffect(() => {
    let alive = true;

    async function boot() {
      const token = getToken();
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const data = await api("/auth/me");
        if (alive) {
          setUser(data.user);
        }
      } catch {
        setToken(null);
      } finally {
        if (alive) setLoading(false);
      }
    }

    boot();
    return () => {
      alive = false;
    };
  }, []);

  const signup = useCallback(async (name, identifier, password, onSuccess) => {
    const data = await api("/auth/signup", { method: "POST", body: { name, identifier, password } });
    setToken(data.token);
    if (onSuccess) await onSuccess(data.user);
    setUser(data.user);
    return data.user;
  }, []);

  const login = useCallback(async (identifier, password, onSuccess) => {
    const data = await api("/auth/login", { method: "POST", body: { identifier, password } });
    setToken(data.token);
    if (onSuccess) await onSuccess(data.user);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  const updateUser = useCallback(nextUser => {
    setUser(prev => (prev ? { ...prev, ...nextUser } : nextUser));
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, signup, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
