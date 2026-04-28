import { env } from "@/config/env";

export type ApiResponse<T> = {
  success: boolean;
  message: string;
  data: T | null;
  errors: string[];
};

export class ApiError extends Error {
  readonly status: number;
  readonly errors: string[];
  readonly isAuthError: boolean;

  constructor(message: string, status: number, errors: string[] = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
    this.isAuthError = status === 401;
  }
}

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  token?: string;
  signal?: AbortSignal;
};

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await fetch(`${env.backendUrl}${path}`, {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  let payload: ApiResponse<T> | null = null;

  try {
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new ApiError("The server returned an invalid response.", response.status);
  }

  if (!response.ok || !payload.success || payload.data === null) {
    throw new ApiError(
      payload.message || "Request failed.",
      response.status,
      payload.errors ?? [],
    );
  }

  return payload.data;
}
