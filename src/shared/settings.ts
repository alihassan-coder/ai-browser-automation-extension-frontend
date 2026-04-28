import { apiRequest } from "@/shared/api";

export type UserProfile = {
  id: number;
  user_id: number;
  full_name: string | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  company: string | null;
  job_title: string | null;
  country: string | null;
  city: string | null;
  address_line_1: string | null;
  address_line_2: string | null;
  postal_code: string | null;
  notes: string | null;
};

export type UserProfilePayload = Omit<UserProfile, "id" | "user_id">;

export type ProviderOption = {
  key: string;
  label: string;
  domains: string[];
  login_url: string | null;
  icon: string;
};

export type StoredCredential = {
  id: number;
  user_id: number;
  provider_key: string;
  provider_label: string;
  site_url: string;
  domain: string;
  login_url: string | null;
  username: string;
  notes: string | null;
  two_factor_notes: string | null;
  is_custom: boolean;
  is_active: boolean;
  created_at: string | null;
  updated_at: string | null;
  last_used_at: string | null;
  password_masked: string;
};

export type CredentialSummary = {
  id: number;
  provider_key: string;
  provider_label: string;
  domain: string;
  login_url: string | null;
  username_hint: string;
  is_active: boolean;
};

export type StoredCredentialPayload = {
  provider_key: string;
  provider_label: string;
  site_url: string;
  login_url: string | null;
  username: string;
  password: string;
  notes: string | null;
  two_factor_notes: string | null;
  is_custom: boolean;
  is_active: boolean;
};

export type ResolvedCredential = {
  id: number;
  provider_key: string;
  provider_label: string;
  domain: string;
  login_url: string | null;
  username: string;
  password: string;
  notes: string | null;
  two_factor_notes: string | null;
};

export async function getUserProfile(token: string): Promise<UserProfile> {
  return apiRequest<UserProfile>("/settings/profile", { token });
}

export async function saveUserProfile(
  payload: UserProfilePayload,
  token: string,
): Promise<UserProfile> {
  return apiRequest<UserProfile>("/settings/profile", {
    method: "PUT",
    token,
    body: payload,
  });
}

export async function listProviderOptions(token: string): Promise<ProviderOption[]> {
  return apiRequest<ProviderOption[]>("/settings/credentials/providers", { token });
}

export async function listStoredCredentials(token: string): Promise<StoredCredential[]> {
  return apiRequest<StoredCredential[]>("/settings/credentials", { token });
}

export async function listCredentialSummaries(token: string): Promise<CredentialSummary[]> {
  return apiRequest<CredentialSummary[]>("/settings/credentials/summaries", { token });
}

export async function createStoredCredential(
  payload: StoredCredentialPayload,
  token: string,
): Promise<StoredCredential> {
  return apiRequest<StoredCredential>("/settings/credentials", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function updateStoredCredential(
  credentialId: number,
  payload: StoredCredentialPayload,
  token: string,
): Promise<StoredCredential> {
  return apiRequest<StoredCredential>(`/settings/credentials/${credentialId}`, {
    method: "PUT",
    token,
    body: payload,
  });
}

export async function deleteStoredCredential(credentialId: number, token: string): Promise<void> {
  await apiRequest<{ deleted: boolean }>(`/settings/credentials/${credentialId}`, {
    method: "DELETE",
    token,
  });
}

export async function resolveCurrentSiteCredential(
  currentUrl: string,
  providerHint: string | undefined,
  token: string,
): Promise<ResolvedCredential> {
  return apiRequest<ResolvedCredential>("/settings/credentials/resolve-current-site", {
    method: "POST",
    token,
    body: {
      current_url: currentUrl,
      provider_hint: providerHint ?? null,
    },
  });
}

export async function resolveCredentialForSite(
  site: string,
  providerHint: string | undefined,
  token: string,
): Promise<ResolvedCredential> {
  return apiRequest<ResolvedCredential>("/settings/credentials/resolve-site", {
    method: "POST",
    token,
    body: {
      site,
      provider_hint: providerHint ?? null,
    },
  });
}

export function toNullableString(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}
