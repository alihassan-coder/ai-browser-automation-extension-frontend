import { apiRequest } from "@/shared/api";

export type AuthUser = {
  id: number;
  full_name: string;
  email: string;
};

export type AuthSession = {
  access_token: string;
  token_type: "bearer";
  user: AuthUser;
};

export type LoginPayload = {
  email: string;
  password: string;
};

export type SignupPayload = {
  full_name: string;
  email: string;
  password: string;
};

const STORAGE_KEY = "authSession";

export async function login(payload: LoginPayload): Promise<AuthSession> {
  return apiRequest<AuthSession>("/auth/login", {
    method: "POST",
    body: payload,
  });
}

export async function signup(payload: SignupPayload): Promise<AuthSession> {
  return apiRequest<AuthSession>("/auth/signup", {
    method: "POST",
    body: payload,
  });
}

export async function loadAuthSession(): Promise<AuthSession | null> {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  return (stored[STORAGE_KEY] as AuthSession | undefined) ?? null;
}

export async function saveAuthSession(session: AuthSession): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: session });
}

export async function clearAuthSession(): Promise<void> {
  await chrome.storage.local.remove(STORAGE_KEY);
}
