const configuredApiBase = (import.meta.env.VITE_API_URL as string | undefined)?.trim();

export const API_BASE_URL = import.meta.env.PROD ? "/api" : configuredApiBase;
