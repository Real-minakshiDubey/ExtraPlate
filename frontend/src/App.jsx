import { useCallback, useEffect, useState } from "react";
import AppShell from "./components/AppShell";
import AuthScreen from "./components/AuthScreen";
import { BrandLogo } from "./components/Icons";
import { ToastProvider, useToast } from "./components/Toast";
import AdminDashboard from "./dashboards/AdminDashboard";
import DonorDashboard from "./dashboards/DonorDashboard";
import NgoDashboard from "./dashboards/NgoDashboard";
import VolunteerDashboard from "./dashboards/VolunteerDashboard";
import { apiRequest } from "./lib/api";

const TOKEN_KEY = "extraplate_token";

function ExtraPlateApp() {
  const toast = useToast();
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [backendStatus, setBackendStatus] = useState("checking"); // checking | online | offline

  // Poll backend health lightly
  useEffect(() => {
    let active = true;
    async function checkHealth() {
      try {
        await apiRequest("/health");
        if (active) setBackendStatus("online");
      } catch {
        if (active) setBackendStatus("offline");
      }
    }
    checkHealth();
    const id = window.setInterval(checkHealth, 30000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  // Restore session from stored JWT token
  useEffect(() => {
    let active = true;
    async function restore() {
      const saved = window.localStorage.getItem(TOKEN_KEY);
      if (!saved) {
        if (active) setBooting(false);
        return;
      }
      try {
        const me = await apiRequest("/auth/me", { token: saved });
        if (active) setUser({ ...me, token: saved });
      } catch {
        window.localStorage.removeItem(TOKEN_KEY);
      } finally {
        if (active) setBooting(false);
      }
    }
    restore();
    return () => {
      active = false;
    };
  }, []);

  const handleAuthenticated = useCallback((session) => {
    window.localStorage.setItem(TOKEN_KEY, session.token);
    setUser(session);
  }, []);

  const handleLogout = useCallback(() => {
    window.localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    toast.info("Signed out safely");
  }, [toast]);

  const handleAuthError = useCallback(() => {
    window.localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    toast.error("Your session expired. Please sign in again.");
  }, [toast]);

  if (booting) {
    return (
      <div className="boot-screen">
        <BrandLogo size={46} />
        <span className="boot-label">ExtraPlate</span>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen onAuthenticated={handleAuthenticated} backendStatus={backendStatus} />
    );
  }

  return (
    <AppShell user={user} backendStatus={backendStatus} onLogout={handleLogout}>
      {user.role === "donor" && (
        <DonorDashboard
          token={user.token}
          userName={user.name}
          onAuthError={handleAuthError}
        />
      )}
      {user.role === "ngo" && (
        <NgoDashboard token={user.token} onAuthError={handleAuthError} />
      )}
      {user.role === "volunteer" && (
        <VolunteerDashboard
          token={user.token}
          userName={user.name}
          onAuthError={handleAuthError}
        />
      )}
      {user.role === "admin" && (
        <AdminDashboard token={user.token} onAuthError={handleAuthError} />
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <ExtraPlateApp />
    </ToastProvider>
  );
}
