import { Route, Routes, useLocation } from "react-router-dom";
import { Navigate } from "react-router-dom";
import { useEffect } from "react";
import { MatchProvider, useMatch } from "./context/MatchContext";
import { useAuth } from "./context/AuthContext";
import AuthPage from "./pages/AuthPage";
import Sidebar from "./components/Sidebar";
import Navbar from "./components/Navbar";
import BottomNav from "./components/BottomNav";
import Footer from "./components/Footer";
import FloatingAssistant from "./components/FloatingAssistant";
import { ErrorState, LoadingState } from "./components/ui";
import Dashboard from "./pages/Dashboard";
import Explainer from "./pages/Explainer";
import Analytics from "./pages/Analytics";
import Players from "./pages/Players";
import CatchUp from "./pages/CatchUp";
import Roadmap from "./pages/Roadmap";
import { ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage } from "./pages/AccountRecovery";

export default function App() {
  const { status, user, error: authError, refresh } = useAuth();
  const location = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  if (["/forgot-password", "/reset-password", "/verify-email"].includes(location.pathname)) {
    return (
      <Routes>
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
      </Routes>
    );
  }

  if (status === "loading") {
    return <div className="grid min-h-screen place-items-center"><LoadingState /></div>;
  }
  if (status === "error") {
    return (
      <div className="grid min-h-screen place-items-center bg-bg px-5 text-ink">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-extrabold">Can’t connect to MatchMind</h1>
          <p role="alert" className="mt-3 text-sm text-mute">{authError}</p>
          <button onClick={() => void refresh()} className="mt-6 rounded-xl bg-lime px-5 py-3 text-sm font-bold text-bg">
            Try again
          </button>
        </div>
      </div>
    );
  }
  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="*" element={<Navigate to="/login" replace state={{ from: location }} />} />
      </Routes>
    );
  }
  if (location.pathname === "/login" || location.pathname === "/register") {
    return <Navigate to="/" replace />;
  }
  return <MatchProvider><MatchApp /></MatchProvider>;
}

function MatchApp() {
  const { loading, error, bundle, reload, source } = useMatch();

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 lg:px-8 lg:pb-10">
          {error && !bundle ? (
            <ErrorState message={error} onRetry={reload} />
          ) : loading && !bundle ? (
            <LoadingState />
          ) : !bundle ? (
            <div className="mx-auto my-16 max-w-lg rounded-2xl border border-line bg-card p-6 text-center">
              <h1 className="text-xl font-extrabold">No live matches right now</h1>
              <p className="mt-2 text-sm leading-relaxed text-mute">
                {source === "sportmonks"
                  ? "Sportmonks returned no live fixtures. We won't replace them with a demo score."
                  : "No match data is available. Start the backend or check its configuration."}
              </p>
              <button
                type="button"
                onClick={reload}
                className="mt-5 rounded-xl bg-lime px-4 py-2.5 text-sm font-bold text-bg"
              >
                Check again
              </button>
            </div>
          ) : (
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/explainer" element={<Explainer />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/players" element={<Players />} />
              <Route path="/catchup" element={<CatchUp />} />
              <Route path="/roadmap" element={<Roadmap />} />
              <Route path="*" element={<Dashboard />} />
            </Routes>
          )}
        </main>
        <Footer />
      </div>
      <FloatingAssistant />
      <BottomNav />
    </div>
  );
}
