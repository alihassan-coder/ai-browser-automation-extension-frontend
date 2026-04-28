const rawBackendUrl = import.meta.env.VITE_BACKEND_URL?.trim();

if (!rawBackendUrl) {
  throw new Error("VITE_BACKEND_URL is not set. Add it to your .env file.");
}

let parsedBackendUrl: URL;

try {
  parsedBackendUrl = new URL(rawBackendUrl);
} catch {
  throw new Error("VITE_BACKEND_URL must be a valid absolute URL.");
}

export const env = {
  backendUrl: parsedBackendUrl.toString().replace(/\/$/, ""),
} as const;
