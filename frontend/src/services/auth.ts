import axios from "axios";

export interface AuthUser {
  id: string;
  email: string;
  created_at: string;
  email_verified: boolean;
  verification_email_sent?: boolean;
}

const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
const http = BASE
  ? axios.create({
      baseURL: BASE.replace(/\/$/, ""),
      timeout: 20000,
      withCredentials: true,
    })
  : null;

function client() {
  if (!http) {
    throw new Error("Sign-in needs the backend. Set VITE_API_URL and start the backend.");
  }
  return http;
}

export async function getCurrentUser() {
  const { data } = await client().get<AuthUser>("/auth/me");
  return data;
}

export async function register(email: string, password: string) {
  const { data } = await client().post<AuthUser>("/auth/register", { email, password });
  return data;
}

export async function login(email: string, password: string) {
  const { data } = await client().post<AuthUser>("/auth/login", { email, password });
  return data;
}

export async function logout() {
  await client().post("/auth/logout");
}

export async function forgotPassword(email: string) {
  const { data } = await client().post<{ message: string }>("/auth/forgot-password", { email });
  return data.message;
}

export async function resetPassword(token: string, password: string) {
  const { data } = await client().post<{ message: string }>("/auth/reset-password", { token, password });
  return data.message;
}

export async function verifyEmail(token: string) {
  const { data } = await client().post<{ message: string }>("/auth/verify-email", { token });
  return data.message;
}

export async function sendVerificationEmail() {
  const { data } = await client().post<{ message: string }>("/auth/send-verification");
  return data.message;
}
