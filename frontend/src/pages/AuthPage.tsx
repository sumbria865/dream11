import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, LoaderCircle, LockKeyhole, UserRoundPlus } from "lucide-react";
import { Logo } from "../components/Sidebar";
import { useAuth } from "../context/AuthContext";

interface ReturnLocation {
  from?: { pathname?: string; search?: string; hash?: string };
}

function errorText(error: unknown) {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (error as { response?: { data?: { detail?: unknown } } }).response;
    if (typeof response?.data?.detail === "string") return response.data.detail;
  }
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

export default function AuthPage({ mode }: { mode: "login" | "register" }) {
  const isRegister = mode === "register";
  const { login, register } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const returnLocation = (location.state as ReturnLocation | null)?.from;
  const returnTo = returnLocation?.pathname?.startsWith("/")
    && !returnLocation.pathname.startsWith("//")
    ? `${returnLocation.pathname}${returnLocation.search ?? ""}${returnLocation.hash ?? ""}`
    : "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (isRegister && password !== confirmPassword) {
      setError("Those passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      await (isRegister ? register(email, password) : login(email, password));
      navigate(returnTo, { replace: true });
    } catch (requestError) {
      setError(errorText(requestError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-bg text-ink">
      <div className="mx-auto grid min-h-screen max-w-6xl items-center gap-8 px-5 py-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:px-10">
        <section className="hidden overflow-hidden rounded-3xl border border-line bg-bg2 lg:block">
          <div className="relative min-h-[620px]">
            <img
              src="/images/cricket-stadium.jpg"
              alt=""
              className="absolute inset-0 h-full w-full object-cover opacity-65"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/55 to-bg/10" />
            <div className="relative flex min-h-[620px] flex-col justify-between p-10">
              <Logo />
              <div className="max-w-md">
                <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-lime">Follow every moment</p>
                <h1 className="text-4xl font-extrabold leading-tight">Cricket makes more sense together.</h1>
                <p className="mt-4 text-sm leading-6 text-mute">
                  Keep the score, players and match story in one simple place.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-md">
          <div className="mb-10 lg:hidden"><Logo /></div>
          <div className="mb-8">
            <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-2xl bg-lime/10 text-lime">
              {isRegister ? <UserRoundPlus className="h-5 w-5" aria-hidden /> : <LockKeyhole className="h-5 w-5" aria-hidden />}
            </div>
            <h2 className="text-3xl font-extrabold tracking-tight">
              {isRegister ? "Create your account" : "Welcome back"}
            </h2>
            <p className="mt-2 text-sm text-mute">
              {isRegister ? "A quick sign-up, then you're back to the match." : "Sign in to pick up where you left off."}
            </p>
          </div>

          <form onSubmit={submit} className="space-y-5">
            <label className="block">
              <span className="mb-2 block text-sm font-semibold">Email address</span>
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-line bg-bg2 px-4 py-3 text-sm outline-none transition focus:border-lime"
              />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold">Password</span>
              <input
                type="password"
                name="password"
                autoComplete={isRegister ? "new-password" : "current-password"}
                required
                minLength={10}
                maxLength={128}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={isRegister ? "At least 10 characters" : "Your password"}
                className="w-full rounded-xl border border-line bg-bg2 px-4 py-3 text-sm outline-none transition focus:border-lime"
              />
            </label>
            {isRegister && (
              <label className="block">
                <span className="mb-2 block text-sm font-semibold">Confirm password</span>
                <input
                  type="password"
                  name="confirm-password"
                  autoComplete="new-password"
                  required
                  minLength={10}
                  maxLength={128}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Type it again"
                  className="w-full rounded-xl border border-line bg-bg2 px-4 py-3 text-sm outline-none transition focus:border-lime"
                />
              </label>
            )}
            {error && (
              <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-lime px-4 py-3.5 text-sm font-extrabold text-bg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : null}
              {busy ? "Please wait…" : isRegister ? "Create account" : "Sign in"}
              {!busy && <ArrowRight className="h-4 w-4" aria-hidden />}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-mute">
            {isRegister ? "Already have an account?" : "New to MatchMind?"}{" "}
            <Link
              to={isRegister ? "/login" : "/register"}
              state={location.state}
              className="font-bold text-lime hover:underline"
            >
              {isRegister ? "Sign in" : "Create an account"}
            </Link>
          </p>
          {!isRegister && (
            <p className="mt-3 text-center text-sm">
              <Link to="/forgot-password" className="font-bold text-lime hover:underline">
                Forgot your password?
              </Link>
            </p>
          )}
          {isRegister && (
            <p className="mt-8 text-center text-xs leading-5 text-mute">
              Use at least 10 characters.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
