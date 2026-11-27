import { useCallback, useState } from "react";
import { Navigate, Route, Routes, useMatch } from "react-router-dom";
import { useAuth } from "./AuthContext.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import TasksPage from "./pages/TasksPage.jsx";

const thor = import.meta.env.VITE_LOGIN_SCENE !== "thanos";

export default function App() {
  const { user, loading } = useAuth();
  const atLogin = Boolean(useMatch("/login"));
  const [throwing, setThrowing] = useState(false);
  const finishThrow = useCallback(() => setThrowing(false), []);
  const leaving = throwing && Boolean(user);

  if (loading) {
    return (
      <div className="splash">
        <div className="spinner" aria-label="Loading" />
      </div>
    );
  }

  function startThrow() {
    setThrowing(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  return (
    <>
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : null} />
        <Route path="/" element={user ? (
          <div className={leaving ? "thor-home-enter" : undefined} inert={leaving || undefined}>
            <TasksPage />
          </div>
        ) : <Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to={user ? "/" : "/login"} replace />} />
      </Routes>
      {((atLogin && !user) || leaving) && (
        <AuthPage thor={thor} leaving={leaving && !atLogin} onThrow={startThrow} onFinish={finishThrow} />
      )}
    </>
  );
}
