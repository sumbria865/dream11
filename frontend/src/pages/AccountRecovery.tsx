import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { forgotPassword, resetPassword, verifyEmail } from "../services/auth";
import { Logo } from "../components/Sidebar";
import { useAuth } from "../context/AuthContext";

function errorText(error: unknown) {
  if (typeof error === "object" && error !== null && "response" in error) {
    const detail = (error as { response?: { data?: { detail?: unknown } } }).response?.data?.detail;
    if (typeof detail === "string") return detail;
  }
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      setMessage(await forgotPassword(email));
    } catch (requestError) {
      setError(errorText(requestError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <RecoveryLayout title="Reset your password">
      <form onSubmit={submit} className="space-y-5">
        <label className="block">
          <span className="mb-2 block text-sm font-semibold">Email address</span>
          <input type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)}
            className="w-full rounded-xl border border-line bg-bg2 px-4 py-3 text-sm outline-none focus:border-lime" />
        </label>
        {message && <p className="rounded-xl border border-ok/30 bg-ok/10 px-4 py-3 text-sm text-ok">{message}</p>}
        {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-lime px-4 py-3.5 text-sm font-extrabold text-bg disabled:opacity-60">
          {busy ? "Please wait…" : "Send reset link"}
        </button>
      </form>
      <Link to="/login" className="mt-5 block text-center text-sm font-bold text-lime hover:underline">Back to sign in</Link>
    </RecoveryLayout>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("Those passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      setMessage(await resetPassword(token, password));
    } catch (requestError) {
      setError(errorText(requestError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <RecoveryLayout title="Choose a new password">
      {!token ? <p className="text-sm text-red-300">This reset link is missing its token.</p> : (
        <form onSubmit={submit} className="space-y-5">
          <PasswordField label="New password" value={password} onChange={setPassword} />
          <PasswordField label="Confirm password" value={confirm} onChange={setConfirm} />
          {message && <p className="rounded-xl border border-ok/30 bg-ok/10 px-4 py-3 text-sm text-ok">{message}</p>}
          {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-lime px-4 py-3.5 text-sm font-extrabold text-bg disabled:opacity-60">
            {busy ? "Please wait…" : "Reset password"}
          </button>
        </form>
      )}
      <Link to="/login" className="mt-5 block text-center text-sm font-bold text-lime hover:underline">Back to sign in</Link>
    </RecoveryLayout>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const { refresh } = useAuth();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const submittedToken = useRef("");

  useEffect(() => {
    if (!token) {
      setError("This verification link is missing its token.");
      return;
    }
    if (submittedToken.current === token) return;
    submittedToken.current = token;
    verifyEmail(token)
      .then(async (response) => {
        setMessage(response);
        await refresh();
      })
      .catch((requestError) => setError(errorText(requestError)));
  }, [token, refresh]);

  return (
    <RecoveryLayout title="Verify your email">
      {message && <p className="rounded-xl border border-ok/30 bg-ok/10 px-4 py-3 text-sm text-ok">{message}</p>}
      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
      <Link to="/login" className="mt-5 block text-center text-sm font-bold text-lime hover:underline">Continue to sign in</Link>
    </RecoveryLayout>
  );
}

function PasswordField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold">{label}</span>
      <input type="password" required minLength={10} maxLength={128} value={value} onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-xl border border-line bg-bg2 px-4 py-3 text-sm outline-none focus:border-lime" />
    </label>
  );
}

function RecoveryLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center bg-bg px-5 text-ink">
      <section className="w-full max-w-md rounded-3xl border border-line bg-card p-6 sm:p-8">
        <div className="mb-6"><Logo /></div>
        <h1 className="mb-6 text-2xl font-extrabold">{title}</h1>
        {children}
      </section>
    </main>
  );
}
