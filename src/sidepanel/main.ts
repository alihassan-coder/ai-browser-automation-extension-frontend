import {
  clearAuthSession,
  loadAuthSession,
  login,
  saveAuthSession,
  signup,
  type AuthSession,
} from "@/shared/auth";
import {
  streamContinueAgentRun,
  streamStartAgentRun,
  type AgentRunResponse,
  type AgentToolCall,
  type AgentToolResultTurn,
} from "@/shared/agent";
import type { AgentEvent } from "@/shared/agent-events";
import { ApiError } from "@/shared/api";
import type {
  BatchActionsParams,
  ClickParams,
  NavigateParams,
  PageState,
  PressKeyParams,
  ScrollParams,
  SelectParams,
  TypeParams,
  WaitParams,
} from "@/shared/protocol";
import {
  createStoredCredential,
  deleteStoredCredential,
  getUserProfile,
  listCredentialSummaries,
  listProviderOptions,
  listStoredCredentials,
  resolveCredentialForSite,
  resolveCurrentSiteCredential,
  saveUserProfile,
  toNullableString,
  updateStoredCredential,
  type CredentialSummary,
  type ProviderOption,
  type StoredCredential,
  type StoredCredentialPayload,
  type UserProfile,
  type UserProfilePayload,
} from "@/shared/settings";
import { call } from "@/tools/browser-bridge";
import { getProviderMeta, getProviderTheme, renderProviderIcon } from "./provider-icons";
import { Timeline } from "./ui";

type AuthMode = "login" | "signup";
type SettingsTab = "profile" | "credentials";
type ActiveTabInfo = { tabId: number; url?: string; title?: string };
type ToolExecutionResult = { uiOutput: string; modelOutput: string };

const AUTO_WAIT_MS = 1200;
const CUSTOM_PROVIDER_KEY = "custom";

const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;

const timelineEl = $("timeline");
const authView = $("authView");
const appView = $("appView");
const loginTabBtn = $<HTMLButtonElement>("loginTabBtn");
const signupTabBtn = $<HTMLButtonElement>("signupTabBtn");
const loginForm = $<HTMLFormElement>("loginForm");
const signupForm = $<HTMLFormElement>("signupForm");
const loginEmailInput = $<HTMLInputElement>("loginEmail");
const loginPasswordInput = $<HTMLInputElement>("loginPassword");
const signupNameInput = $<HTMLInputElement>("signupName");
const signupEmailInput = $<HTMLInputElement>("signupEmail");
const signupPasswordInput = $<HTMLInputElement>("signupPassword");
const loginSubmitBtn = $<HTMLButtonElement>("loginSubmitBtn");
const signupSubmitBtn = $<HTMLButtonElement>("signupSubmitBtn");
const userBadge = $("userBadge");
const userName = $("userName");
const settingsBtn = $<HTMLButtonElement>("settingsBtn");
const logoutBtn = $<HTMLButtonElement>("logoutBtn");
const input = $<HTMLTextAreaElement>("input");
const sendBtn = $<HTMLButtonElement>("sendBtn");
const stopBtn = $<HTMLButtonElement>("stopBtn");
const clearBtn = $<HTMLButtonElement>("clearBtn");
const statusDot = $("statusDot");
const statusText = $("statusText");

const settingsPanel = $("settingsPanel");
const settingsBackdrop = $<HTMLButtonElement>("settingsBackdrop");
const settingsCloseBtn = $<HTMLButtonElement>("settingsCloseBtn");
const profileTabBtn = $<HTMLButtonElement>("profileTabBtn");
const credentialsTabBtn = $<HTMLButtonElement>("credentialsTabBtn");
const profilePanel = $("profilePanel");
const credentialsPanel = $("credentialsPanel");
const profileFeedback = $("profileFeedback");
const credentialFeedback = $("credentialFeedback");

const profileForm = $<HTMLFormElement>("profileForm");
const profileFullNameInput = $<HTMLInputElement>("profileFullName");
const profileFirstNameInput = $<HTMLInputElement>("profileFirstName");
const profileLastNameInput = $<HTMLInputElement>("profileLastName");
const profileEmailInput = $<HTMLInputElement>("profileEmail");
const profilePhoneInput = $<HTMLInputElement>("profilePhone");
const profileCompanyInput = $<HTMLInputElement>("profileCompany");
const profileJobTitleInput = $<HTMLInputElement>("profileJobTitle");
const profileCountryInput = $<HTMLInputElement>("profileCountry");
const profileCityInput = $<HTMLInputElement>("profileCity");
const profileAddressLine1Input = $<HTMLInputElement>("profileAddressLine1");
const profileAddressLine2Input = $<HTMLInputElement>("profileAddressLine2");
const profilePostalCodeInput = $<HTMLInputElement>("profilePostalCode");
const profileNotesInput = $<HTMLTextAreaElement>("profileNotes");
const profileSaveBtn = $<HTMLButtonElement>("profileSaveBtn");

const credentialForm = $<HTMLFormElement>("credentialForm");
const credentialTitle = $("credentialTitle");
const credentialHint = $("credentialHint");
const credentialProviderSelect = $<HTMLSelectElement>("credentialProvider");
const selectedProviderBadge = $("selectedProviderBadge");
const selectedProviderIcon = $("selectedProviderIcon");
const selectedProviderName = $("selectedProviderName");
const selectedProviderMeta = $("selectedProviderMeta");
const credentialSiteUrlInput = $<HTMLInputElement>("credentialSiteUrl");
const credentialLoginUrlInput = $<HTMLInputElement>("credentialLoginUrl");
const credentialProviderLabelInput = $<HTMLInputElement>("credentialProviderLabel");
const credentialUsernameInput = $<HTMLInputElement>("credentialUsername");
const credentialPasswordInput = $<HTMLInputElement>("credentialPassword");
const toggleCredentialPasswordBtn = $<HTMLButtonElement>("toggleCredentialPasswordBtn");
const credentialNotesInput = $<HTMLTextAreaElement>("credentialNotes");
const credentialTwoFactorInput = $<HTMLTextAreaElement>("credentialTwoFactorNotes");
const credentialIsActiveInput = $<HTMLInputElement>("credentialIsActive");
const credentialSaveBtn = $<HTMLButtonElement>("credentialSaveBtn");
const credentialCancelBtn = $<HTMLButtonElement>("credentialCancelBtn");
const credentialsList = $("credentialsList");
const credentialsEmpty = $("credentialsEmpty");

const timeline = new Timeline(timelineEl);

let authMode: AuthMode = "login";
let settingsTab: SettingsTab = "profile";
let authSession: AuthSession | null = null;
let activeRunAbortController: AbortController | null = null;
let providers: ProviderOption[] = [];
let profile: UserProfile | null = null;
let credentials: StoredCredential[] = [];
let settingsLoaded = false;
let loadingSettings = false;
let editingCredentialId: number | null = null;

async function init() {
  authSession = await loadAuthSession();
  bindEvents();
  renderAuthState();
  resetCredentialForm();
  setStatus(authSession ? "Ready" : "Log in to continue");
}

function bindEvents() {
  sendBtn.addEventListener("click", () => {
    void send();
  });
  stopBtn.addEventListener("click", stop);
  clearBtn.addEventListener("click", () => timeline.clear());
  loginTabBtn.addEventListener("click", () => setAuthMode("login"));
  signupTabBtn.addEventListener("click", () => setAuthMode("signup"));
  loginForm.addEventListener("submit", (event) => {
    void handleLoginSubmit(event);
  });
  signupForm.addEventListener("submit", (event) => {
    void handleSignupSubmit(event);
  });
  logoutBtn.addEventListener("click", () => {
    void handleLogout();
  });
  settingsBtn.addEventListener("click", () => {
    void openSettings();
  });
  settingsBackdrop.addEventListener("click", closeSettings);
  settingsCloseBtn.addEventListener("click", closeSettings);
  profileTabBtn.addEventListener("click", () => setSettingsTab("profile"));
  credentialsTabBtn.addEventListener("click", () => setSettingsTab("credentials"));
  profileForm.addEventListener("submit", (event) => {
    void handleProfileSubmit(event);
  });
  credentialForm.addEventListener("submit", (event) => {
    void handleCredentialSubmit(event);
  });
  credentialCancelBtn.addEventListener("click", () => resetCredentialForm());
  credentialProviderSelect.addEventListener("change", () => handleProviderSelectionChange());
  toggleCredentialPasswordBtn.addEventListener("click", toggleCredentialPasswordVisibility);
  credentialsList.addEventListener("click", (event) => {
    void handleCredentialListClick(event);
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  });
  input.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 140)}px`;
  });
  document.querySelectorAll<HTMLButtonElement>(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      input.value = chip.dataset.prompt ?? "";
      void send();
    });
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !settingsPanel.classList.contains("hidden")) {
      closeSettings();
    }
  });
}

function renderAuthState() {
  const isAuthenticated = authSession !== null;
  authView.classList.toggle("hidden", isAuthenticated);
  appView.classList.toggle("hidden", !isAuthenticated);
  userBadge.classList.toggle("hidden", !isAuthenticated);
  clearBtn.classList.toggle("hidden", !isAuthenticated);
  settingsBtn.classList.toggle("hidden", !isAuthenticated);

  if (authSession) {
    userName.textContent = authSession.user.full_name;
  } else {
    userName.textContent = "";
    closeSettings();
  }

  setAuthMode(authMode);
}

function setAuthMode(mode: AuthMode) {
  authMode = mode;
  loginTabBtn.classList.toggle("active", mode === "login");
  signupTabBtn.classList.toggle("active", mode === "signup");
  loginForm.classList.toggle("hidden", mode !== "login");
  signupForm.classList.toggle("hidden", mode !== "signup");
}

function setSettingsTab(tab: SettingsTab) {
  settingsTab = tab;
  profileTabBtn.classList.toggle("active", tab === "profile");
  credentialsTabBtn.classList.toggle("active", tab === "credentials");
  profilePanel.classList.toggle("hidden", tab !== "profile");
  credentialsPanel.classList.toggle("hidden", tab !== "credentials");
}

function openSettingsShell() {
  settingsPanel.classList.remove("hidden");
}

function closeSettings() {
  settingsPanel.classList.add("hidden");
}

async function openSettings() {
  if (!authSession) {
    setStatus("Log in to continue.", "error");
    return;
  }

  openSettingsShell();
  setSettingsTab(settingsTab);

  if (!settingsLoaded && !loadingSettings) {
    await loadSettingsData();
  }
}

async function loadSettingsData() {
  if (!authSession || loadingSettings) {
    return;
  }

  loadingSettings = true;
  setStatus("Loading settings...", "working");

  try {
    const [loadedProfile, loadedProviders, loadedCredentials] = await Promise.all([
      getUserProfile(authSession.access_token),
      listProviderOptions(authSession.access_token),
      listStoredCredentials(authSession.access_token),
    ]);

    profile = loadedProfile;
    providers = loadedProviders;
    credentials = loadedCredentials;
    settingsLoaded = true;

    populateProfileForm(profile);
    populateProviderSelect();
    renderCredentialsList();
    resetCredentialForm();

    setStatus("Settings loaded.");
  } catch (error) {
    if (await handleAuthFailure(error)) {
      return;
    }
    setStatus(getErrorMessage(error), "error");
  } finally {
    loadingSettings = false;
  }
}

async function refreshCredentials() {
  if (!authSession) {
    return;
  }

  credentials = await listStoredCredentials(authSession.access_token);
  renderCredentialsList();
}

async function handleLoginSubmit(event: SubmitEvent) {
  event.preventDefault();
  toggleAuthBusyState("login", true);
  setStatus("Signing in...", "working");

  try {
    const session = await login({
      email: loginEmailInput.value.trim(),
      password: loginPasswordInput.value,
    });
    await saveAuthSession(session);
    authSession = session;
    settingsLoaded = false;
    loginForm.reset();
    renderAuthState();
    setStatus("Login successful.");
  } catch (error) {
    if (await handleAuthFailure(error)) {
      return;
    }
    setStatus(getErrorMessage(error), "error");
  } finally {
    toggleAuthBusyState("login", false);
  }
}

async function handleSignupSubmit(event: SubmitEvent) {
  event.preventDefault();
  toggleAuthBusyState("signup", true);
  setStatus("Creating account...", "working");

  try {
    const session = await signup({
      full_name: signupNameInput.value.trim(),
      email: signupEmailInput.value.trim(),
      password: signupPasswordInput.value,
    });
    await saveAuthSession(session);
    authSession = session;
    settingsLoaded = false;
    signupForm.reset();
    renderAuthState();
    setStatus("Account created successfully.");
  } catch (error) {
    if (await handleAuthFailure(error)) {
      return;
    }
    setStatus(getErrorMessage(error), "error");
  } finally {
    toggleAuthBusyState("signup", false);
  }
}

async function handleLogout() {
  stop();
  await clearAuthSession();
  authSession = null;
  profile = null;
  credentials = [];
  providers = [];
  settingsLoaded = false;
  editingCredentialId = null;
  setAuthMode("login");
  renderAuthState();
  setStatus("Logged out.");
}

async function handleProfileSubmit(event: SubmitEvent) {
  event.preventDefault();

  if (!authSession) {
    return;
  }

  profileSaveBtn.disabled = true;
  setStatus("Saving profile...", "working");
  clearFeedback(profileFeedback);

  try {
    profile = await saveUserProfile(collectProfilePayload(), authSession.access_token);
    populateProfileForm(profile);
    showFeedback(profileFeedback, "success", "Your personal profile was saved successfully.");
    setStatus("Profile saved successfully.");
  } catch (error) {
    if (await handleAuthFailure(error)) {
      return;
    }
    showFeedback(profileFeedback, "error", getFriendlyProfileErrorMessage(error));
    setStatus(getErrorMessage(error), "error");
  } finally {
    profileSaveBtn.disabled = false;
  }
}

async function handleCredentialSubmit(event: SubmitEvent) {
  event.preventDefault();

  if (!authSession) {
    return;
  }

  const payload = collectCredentialPayload();
  credentialSaveBtn.disabled = true;
  setStatus(editingCredentialId === null ? "Saving credential..." : "Updating credential...", "working");
  clearFeedback(credentialFeedback);

  try {
    if (editingCredentialId === null) {
      await createStoredCredential(payload, authSession.access_token);
      showFeedback(credentialFeedback, "success", `Saved ${payload.provider_label} successfully. The agent can use it when you explicitly ask to log in.`);
      setStatus("Credential saved successfully.");
    } else {
      await updateStoredCredential(editingCredentialId, payload, authSession.access_token);
      showFeedback(credentialFeedback, "success", `Updated ${payload.provider_label} successfully.`);
      setStatus("Credential updated successfully.");
    }

    await refreshCredentials();
    resetCredentialForm(payload.provider_key);
  } catch (error) {
    if (await handleAuthFailure(error)) {
      return;
    }
    showFeedback(credentialFeedback, "error", getFriendlyCredentialErrorMessage(error));
    setStatus(getErrorMessage(error), "error");
  } finally {
    credentialSaveBtn.disabled = false;
  }
}

async function handleCredentialListClick(event: Event) {
  const target = event.target as HTMLElement | null;
  const actionButton = target?.closest<HTMLButtonElement>("[data-action]");
  if (!actionButton) {
    return;
  }

  const credentialId = Number(actionButton.dataset.credentialId);
  if (!Number.isFinite(credentialId)) {
    return;
  }

  const credential = credentials.find((item) => item.id === credentialId);
  if (!credential) {
    return;
  }

  const action = actionButton.dataset.action;
  if (action === "edit") {
    beginCredentialEdit(credential);
    return;
  }

  if (action === "delete" && authSession) {
    const confirmed = window.confirm(`Delete the saved credential for ${credential.provider_label}?`);
    if (!confirmed) {
      return;
    }

    setStatus("Deleting credential...", "working");
    try {
      await deleteStoredCredential(credentialId, authSession.access_token);
      await refreshCredentials();
      if (editingCredentialId === credentialId) {
        resetCredentialForm();
      }
      showFeedback(credentialFeedback, "success", `Removed ${credential.provider_label} successfully.`);
      setStatus("Credential deleted successfully.");
    } catch (error) {
      if (await handleAuthFailure(error)) {
        return;
      }
      showFeedback(credentialFeedback, "error", getFriendlyCredentialErrorMessage(error));
      setStatus(getErrorMessage(error), "error");
    }
  }
}

function toggleAuthBusyState(mode: AuthMode, isBusy: boolean) {
  const form = mode === "login" ? loginForm : signupForm;
  const button = mode === "login" ? loginSubmitBtn : signupSubmitBtn;
  form.classList.toggle("disabled", isBusy);
  button.disabled = isBusy;
}

function populateProfileForm(data: UserProfile) {
  profileFullNameInput.value = data.full_name ?? "";
  profileFirstNameInput.value = data.first_name ?? "";
  profileLastNameInput.value = data.last_name ?? "";
  profileEmailInput.value = data.email ?? "";
  profilePhoneInput.value = data.phone ?? "";
  profileCompanyInput.value = data.company ?? "";
  profileJobTitleInput.value = data.job_title ?? "";
  profileCountryInput.value = data.country ?? "";
  profileCityInput.value = data.city ?? "";
  profileAddressLine1Input.value = data.address_line_1 ?? "";
  profileAddressLine2Input.value = data.address_line_2 ?? "";
  profilePostalCodeInput.value = data.postal_code ?? "";
  profileNotesInput.value = data.notes ?? "";
}

function collectProfilePayload(): UserProfilePayload {
  return {
    full_name: toNullableString(profileFullNameInput.value),
    first_name: toNullableString(profileFirstNameInput.value),
    last_name: toNullableString(profileLastNameInput.value),
    email: toNullableString(profileEmailInput.value),
    phone: toNullableString(profilePhoneInput.value),
    company: toNullableString(profileCompanyInput.value),
    job_title: toNullableString(profileJobTitleInput.value),
    country: toNullableString(profileCountryInput.value),
    city: toNullableString(profileCityInput.value),
    address_line_1: toNullableString(profileAddressLine1Input.value),
    address_line_2: toNullableString(profileAddressLine2Input.value),
    postal_code: toNullableString(profilePostalCodeInput.value),
    notes: toNullableString(profileNotesInput.value),
  };
}

function populateProviderSelect() {
  credentialProviderSelect.innerHTML = providers
    .map(
      (provider) =>
        `<option value="${escapeHtml(provider.key)}">${escapeHtml(provider.label)}</option>`,
    )
    .join("");
}

function renderCredentialsList() {
  credentialsEmpty.classList.toggle("hidden", credentials.length > 0);

  credentialsList.innerHTML = credentials
    .map((credential) => {
      const provider = getProviderForCredential(credential);
      const theme = getProviderTheme(provider.icon);
      return `
        <article class="credential-card${credential.is_active ? "" : " inactive"}">
          <div class="credential-card-top">
            <div class="credential-brand">
              <span class="credential-brand-icon" style="--provider-bg:${theme.background}; --provider-fg:${theme.foreground};">
                ${renderProviderIcon(provider)}
              </span>
              <div class="credential-brand-copy">
                <strong>${escapeHtml(credential.provider_label)}</strong>
                <span>${escapeHtml(credential.domain)}</span>
              </div>
            </div>
            <div class="credential-card-actions">
              <button class="mini-btn" type="button" data-action="edit" data-credential-id="${credential.id}">Edit</button>
              <button class="mini-btn danger" type="button" data-action="delete" data-credential-id="${credential.id}">Delete</button>
            </div>
          </div>
          <div class="credential-meta-grid">
            <div><span class="meta-label">Username</span><span>${escapeHtml(credential.username)}</span></div>
            <div><span class="meta-label">Password</span><span>${escapeHtml(credential.password_masked)}</span></div>
            <div><span class="meta-label">Login URL</span><span>${escapeHtml(credential.login_url ?? "Auto")}</span></div>
            <div><span class="meta-label">Status</span><span>${credential.is_active ? "Active" : "Inactive"}</span></div>
          </div>
        </article>
      `;
    })
    .join("");
}

function beginCredentialEdit(credential: StoredCredential) {
  editingCredentialId = credential.id;
  credentialTitle.textContent = "Edit saved website credential";
  credentialHint.textContent = "Update the login details the agent can use for this website.";
  credentialSaveBtn.textContent = "Update credential";
  credentialProviderSelect.value = credential.provider_key;
  credentialProviderLabelInput.value = credential.provider_label;
  credentialSiteUrlInput.value = credential.site_url;
  credentialLoginUrlInput.value = credential.login_url ?? "";
  credentialUsernameInput.value = credential.username;
  credentialPasswordInput.value = "";
  credentialPasswordInput.placeholder = "Enter a new password to replace the current one";
  credentialPasswordInput.type = "password";
  toggleCredentialPasswordBtn.setAttribute("aria-pressed", "false");
  toggleCredentialPasswordBtn.setAttribute("aria-label", "Show password");
  credentialNotesInput.value = credential.notes ?? "";
  credentialTwoFactorInput.value = credential.two_factor_notes ?? "";
  credentialIsActiveInput.checked = credential.is_active;
  syncProviderUi();
  updateProviderFieldVisibility();
}

function resetCredentialForm(providerKey = credentialProviderSelect.value || CUSTOM_PROVIDER_KEY) {
  editingCredentialId = null;
  credentialForm.reset();
  credentialTitle.textContent = "Save a website credential";
  credentialHint.textContent = "The agent can use these details only when you explicitly ask it to log in.";
  credentialSaveBtn.textContent = "Save credential";
  credentialPasswordInput.placeholder = "Enter password";
  credentialPasswordInput.type = "password";
  toggleCredentialPasswordBtn.setAttribute("aria-pressed", "false");
  toggleCredentialPasswordBtn.setAttribute("aria-label", "Show password");
  credentialIsActiveInput.checked = true;
  credentialProviderSelect.value = providerKey;
  handleProviderSelectionChange();
}

function handleProviderSelectionChange() {
  const provider = getSelectedProvider();
  const isCustom = provider.key === CUSTOM_PROVIDER_KEY;

  credentialProviderLabelInput.value = isCustom ? credentialProviderLabelInput.value : provider.label;

  if (editingCredentialId === null) {
    if (!credentialSiteUrlInput.value.trim() && provider.domains[0]) {
      credentialSiteUrlInput.value = `https://${provider.domains[0]}`;
    }
    if (!credentialLoginUrlInput.value.trim() && provider.login_url) {
      credentialLoginUrlInput.value = provider.login_url;
    }
  }

  syncProviderUi();
  updateProviderFieldVisibility();
}

function syncProviderUi() {
  const provider = getSelectedProvider();
  const theme = getProviderTheme(provider.icon);
  selectedProviderBadge.setAttribute("style", `--provider-bg:${theme.background}; --provider-fg:${theme.foreground};`);
  selectedProviderIcon.innerHTML = renderProviderIcon(provider);
  selectedProviderName.textContent = provider.label;
  selectedProviderMeta.textContent = getProviderMeta(provider);
}

function updateProviderFieldVisibility() {
  const isCustom = credentialProviderSelect.value === CUSTOM_PROVIDER_KEY;
  credentialProviderLabelInput.closest(".field")?.classList.toggle("hidden", !isCustom);
}

function collectCredentialPayload(): StoredCredentialPayload {
  const provider = getSelectedProvider();
  const providerLabel = provider.key === CUSTOM_PROVIDER_KEY
    ? credentialProviderLabelInput.value.trim()
    : provider.label;

  return {
    provider_key: provider.key,
    provider_label: providerLabel,
    site_url: credentialSiteUrlInput.value.trim(),
    login_url: toNullableString(credentialLoginUrlInput.value),
    username: credentialUsernameInput.value.trim(),
    password: credentialPasswordInput.value,
    notes: toNullableString(credentialNotesInput.value),
    two_factor_notes: toNullableString(credentialTwoFactorInput.value),
    is_custom: provider.key === CUSTOM_PROVIDER_KEY,
    is_active: credentialIsActiveInput.checked,
  };
}

function toggleCredentialPasswordVisibility() {
  const shouldShow = credentialPasswordInput.type === "password";
  credentialPasswordInput.type = shouldShow ? "text" : "password";
  toggleCredentialPasswordBtn.setAttribute("aria-pressed", shouldShow ? "true" : "false");
  toggleCredentialPasswordBtn.setAttribute("aria-label", shouldShow ? "Hide password" : "Show password");
}

function getSelectedProvider(): ProviderOption {
  return (
    providers.find((provider) => provider.key === credentialProviderSelect.value) ?? {
      key: CUSTOM_PROVIDER_KEY,
      label: "Custom",
      domains: [],
      login_url: null,
      icon: "custom",
    }
  );
}

function getProviderForCredential(credential: StoredCredential): ProviderOption {
  return (
    providers.find((provider) => provider.key === credential.provider_key) ?? {
      key: credential.provider_key,
      label: credential.provider_label,
      domains: [credential.domain],
      login_url: credential.login_url,
      icon: credential.is_custom ? "custom" : credential.provider_key,
    }
  );
}

async function send() {
  const task = input.value.trim();

  if (!authSession) {
    setStatus("Log in to continue.", "error");
    return;
  }

  if (!task) {
    return;
  }

  const abortController = new AbortController();
  activeRunAbortController = abortController;

  try {
    const tab = await call<ActiveTabInfo>({ type: "GET_ACTIVE_TAB" });
    timeline.userMessage(task);
    emitTimelineEvent({ type: "run_start", task, tabUrl: tab.url ?? "" });
    emitTimelineEvent({ type: "step_start", step: 1 });
    emitTimelineEvent({ type: "llm_start", step: 1 });
    input.value = "";
    input.style.height = "auto";
    sendBtn.disabled = true;
    stopBtn.classList.remove("hidden");
    setStatus("Working...", "working");

    const initialResponse = await streamStartAgentRun(
      task,
      authSession.access_token,
      (token) => emitTimelineEvent({ type: "llm_token", token }),
      abortController.signal,
    );
    await runAgentTask(initialResponse, authSession.access_token, abortController.signal);

    if (!abortController.signal.aborted) {
      setStatus("Ready");
    }
  } catch (error) {
    if (isStoppedError(error)) {
      emitTimelineEvent({ type: "run_end", reason: "stopped" });
      setStatus("Stopped.");
      return;
    }

    if (await handleAuthFailure(error)) {
      emitTimelineEvent({ type: "run_end", reason: "stopped" });
      return;
    }

    emitTimelineEvent({
      type: "run_end",
      reason: "error",
      error: getErrorMessage(error),
    });
    setStatus(getErrorMessage(error), "error");
  } finally {
    if (activeRunAbortController === abortController) {
      activeRunAbortController = null;
    }
    sendBtn.disabled = false;
    stopBtn.classList.add("hidden");
  }
}

async function runAgentTask(
  initialResponse: AgentRunResponse,
  accessToken: string,
  signal: AbortSignal,
) {
  let response = initialResponse;

  while (true) {
    if (signal.aborted) {
      emitTimelineEvent({ type: "run_end", reason: "stopped" });
      return;
    }
    emitTimelineEvent({ type: "llm_end", step: response.step, text: response.assistant.content });

    if (response.assistant.content.trim()) {
      emitTimelineEvent({ type: "agent_message", text: response.assistant.content });
    }

    if (response.done || response.assistant.tool_call === null) {
      emitTimelineEvent({ type: "run_end", reason: "done" });
      return;
    }

    const toolCall = response.assistant.tool_call;
    emitTimelineEvent({
      type: "tool_start",
      id: toolCall.id,
      name: toolCall.name,
      args: toolCall.args,
    });

    let toolResult: AgentToolResultTurn;
    try {
      const output = await executeToolCall(toolCall, signal);
      emitTimelineEvent({ type: "tool_end", id: toolCall.id, output: output.uiOutput });
      toolResult = {
        role: "tool_result",
        tool_call_id: toolCall.id,
        tool_name: toolCall.name,
        content: output.modelOutput,
        is_error: false,
      };
    } catch (error) {
      const message = getErrorMessage(error);
      emitTimelineEvent({ type: "tool_error", id: toolCall.id, error: message });
      toolResult = {
        role: "tool_result",
        tool_call_id: toolCall.id,
        tool_name: toolCall.name,
        content: `error: ${message}`,
        is_error: true,
      };
    }

    emitTimelineEvent({ type: "step_start", step: response.step + 1 });
    emitTimelineEvent({ type: "llm_start", step: response.step + 1 });
    response = await streamContinueAgentRun(
      response.session_id,
      accessToken,
      (token) => emitTimelineEvent({ type: "llm_token", token }),
      toolResult,
      signal,
    );
  }
}

async function executeToolCall(
  toolCall: AgentToolCall,
  signal: AbortSignal,
): Promise<ToolExecutionResult> {
  if (signal.aborted) {
    throw new Error("Agent run stopped.");
  }

  if (!authSession) {
    throw new Error("Log in to continue.");
  }

  const tab = await call<ActiveTabInfo>({ type: "GET_ACTIVE_TAB" }, signal);
  const tabId = tab.tabId;
  let result: ToolExecutionResult;

  switch (toolCall.name) {
    case "get_user_profile": {
      const userProfile = await getUserProfile(authSession.access_token);
      result = {
        uiOutput: summarizeProfile(userProfile),
        modelOutput: JSON.stringify(userProfile, null, 2),
      };
      break;
    }
    case "get_saved_credential": {
      if (!tab.url) {
        throw new Error("The current tab URL is not available.");
      }

      const providerHint = toNullableString(String(toolCall.args.providerHint ?? "")) ?? undefined;
      const credential = await resolveCurrentSiteCredential(
        tab.url,
        providerHint,
        authSession.access_token,
      );
      result = {
        uiOutput: `Credential ready for ${credential.provider_label} using ${credential.username}. Password hidden.`,
        modelOutput: JSON.stringify(credential, null, 2),
      };
      break;
    }
    case "list_saved_credential_sites": {
      const summaries = await listCredentialSummaries(authSession.access_token);
      result = {
        uiOutput: summarizeCredentialSites(summaries),
        modelOutput: JSON.stringify(summaries, null, 2),
      };
      break;
    }
    case "get_saved_credential_for_site": {
      const site = String(toolCall.args.site ?? "").trim();
      if (!site) {
        throw new Error("A site value is required.");
      }

      const providerHint = toNullableString(String(toolCall.args.providerHint ?? "")) ?? undefined;
      const credential = await resolveCredentialForSite(
        site,
        providerHint,
        authSession.access_token,
      );
      result = {
        uiOutput: `Credential found for ${credential.provider_label} on ${credential.domain}. Username available. Password hidden.`,
        modelOutput: JSON.stringify(credential, null, 2),
      };
      break;
    }
    case "read_page": {
      const state = await call<PageState>({ type: "GET_PAGE_STATE", tabId }, signal);
      const serialized = serializePageState(state);
      result = { uiOutput: serialized, modelOutput: serialized };
      break;
    }
    case "batch_actions": {
      const response = await call<{ detail?: string }>({
        type: "BATCH_ACTIONS",
        tabId,
        params: toolCall.args as unknown as BatchActionsParams,
      }, signal);
      const detail = getActionDetail(response, "Batch action execution failed.");
      result = { uiOutput: detail, modelOutput: detail };
      break;
    }
    case "click": {
      await call({ type: "HIGHLIGHT", tabId, elementId: String(toolCall.args.elementId ?? "") }, signal);
      const response = await call<{ detail?: string }>({
        type: "CLICK",
        tabId,
        params: toolCall.args as unknown as ClickParams,
      }, signal);
      const detail = getActionDetail(response, "Click action failed.");
      result = { uiOutput: detail, modelOutput: detail };
      break;
    }
    case "type": {
      await call({ type: "HIGHLIGHT", tabId, elementId: String(toolCall.args.elementId ?? "") }, signal);
      const response = await call<{ detail?: string }>({
        type: "TYPE",
        tabId,
        params: toolCall.args as unknown as TypeParams,
      }, signal);
      const detail = getActionDetail(response, "Type action failed.");
      result = { uiOutput: detail, modelOutput: detail };
      break;
    }
    case "scroll": {
      const response = await call<{ detail?: string }>({
        type: "SCROLL",
        tabId,
        params: toolCall.args as unknown as ScrollParams,
      }, signal);
      const detail = getActionDetail(response, "Scroll action failed.");
      result = { uiOutput: detail, modelOutput: detail };
      break;
    }
    case "navigate": {
      const response = await call<{ detail?: string }>({
        type: "NAVIGATE",
        tabId,
        params: toolCall.args as unknown as NavigateParams,
      }, signal);
      const detail = getActionDetail(response, "Navigation failed.");
      result = { uiOutput: detail, modelOutput: detail };
      break;
    }
    case "press_key": {
      const response = await call<{ detail?: string }>({
        type: "PRESS_KEY",
        tabId,
        params: toolCall.args as unknown as PressKeyParams,
      }, signal);
      const detail = getActionDetail(response, "Key press failed.");
      result = { uiOutput: detail, modelOutput: detail };
      break;
    }
    case "select": {
      await call({ type: "HIGHLIGHT", tabId, elementId: String(toolCall.args.elementId ?? "") }, signal);
      const response = await call<{ detail?: string }>({
        type: "SELECT",
        tabId,
        params: toolCall.args as unknown as SelectParams,
      }, signal);
      const detail = getActionDetail(response, "Select action failed.");
      result = { uiOutput: detail, modelOutput: detail };
      break;
    }
    case "wait": {
      const response = await call<{ detail?: string }>({
        type: "WAIT",
        params: toolCall.args as unknown as WaitParams,
      }, signal);
      const detail = getActionDetail(response, "Wait action failed.");
      result = { uiOutput: detail, modelOutput: detail };
      break;
    }
    case "take_screenshot": {
      const response = await call<{ dataUrl: string }>({
        type: "TAKE_SCREENSHOT",
        tabId,
      }, signal);
      result = { uiOutput: response.dataUrl, modelOutput: response.dataUrl };
      break;
    }
    default:
      throw new Error(`Unsupported tool: ${toolCall.name}`);
  }

  const autoWaitNote = await maybeApplyAutoWait(toolCall, signal);
  if (!autoWaitNote) {
    return result;
  }

  return {
    uiOutput: appendToolNote(result.uiOutput, autoWaitNote),
    modelOutput: appendToolNote(result.modelOutput, autoWaitNote),
  };
}

async function maybeApplyAutoWait(toolCall: AgentToolCall, signal: AbortSignal): Promise<string> {
  if (signal.aborted || !shouldAutoWait(toolCall)) {
    return "";
  }

  emitTimelineEvent({
    type: "run_note",
    text: "Waiting briefly for the page to settle.",
  });

  const waitEventId = `auto-wait-${toolCall.id}`;
  emitTimelineEvent({
    type: "tool_start",
    id: waitEventId,
    name: "wait",
    args: { ms: AUTO_WAIT_MS, automatic: true },
  });

  const result = await call<{ detail: string }>({
    type: "WAIT",
    params: { ms: AUTO_WAIT_MS },
  }, signal);

  emitTimelineEvent({
    type: "tool_end",
    id: waitEventId,
    output: getActionDetail(result, "Automatic wait failed."),
  });

  return `Auto wait applied: ${getActionDetail(result, "Automatic wait failed.")}`;
}

function shouldAutoWait(toolCall: AgentToolCall): boolean {
  if (toolCall.name === "batch_actions") {
    const actions = Array.isArray(toolCall.args.actions) ? toolCall.args.actions : [];
    return actions.some((item) => {
      if (!item || typeof item !== "object") {
        return false;
      }

      const actionType = String((item as Record<string, unknown>).type ?? "").toLowerCase();
      if (actionType === "click" || actionType === "select") {
        return true;
      }

      if (actionType === "type") {
        return Boolean((item as Record<string, unknown>).submit);
      }

      if (actionType === "press_key") {
        const key = String((item as Record<string, unknown>).key ?? "").toLowerCase();
        return ["enter", "tab", "escape", "arrowdown", "arrowup"].includes(key);
      }

      return false;
    });
  }

  if (toolCall.name === "navigate" || toolCall.name === "click" || toolCall.name === "select") {
    return true;
  }

  if (toolCall.name === "type") {
    return Boolean(toolCall.args.submit);
  }

  if (toolCall.name === "press_key") {
    const key = String(toolCall.args.key ?? "").toLowerCase();
    return ["enter", "tab", "escape", "arrowdown", "arrowup"].includes(key);
  }

  return false;
}

function serializePageState(state: PageState): string {
  return JSON.stringify(
    {
      url: state.url,
      title: state.title,
      elements: state.nodes.map((node) => ({
        id: node.id,
        role: node.role,
        name: node.name,
        value: node.value,
        description: node.description,
        disabled: node.disabled,
        checked: node.checked,
        expanded: node.expanded,
        selected: node.selected,
        focused: node.focused,
        required: node.required,
      })),
    },
    null,
    2,
  );
}

function summarizeProfile(userProfile: UserProfile): string {
  const parts = [
    userProfile.full_name,
    userProfile.email,
    userProfile.phone,
    userProfile.company,
    userProfile.country,
  ].filter(Boolean);

  return parts.length > 0
    ? `Profile loaded: ${parts.join(" | ")}`
    : "Profile loaded. No personal details are saved yet.";
}

function summarizeCredentialSites(summaries: CredentialSummary[]): string {
  if (summaries.length === 0) {
    return "No saved credential sites are available yet.";
  }

  const activeSummaries = summaries.filter((item) => item.is_active);
  const preview = activeSummaries.slice(0, 6).map((item) => `${item.provider_label} (${item.domain})`);
  const remaining = activeSummaries.length - preview.length;

  return remaining > 0
    ? `Saved credential sites: ${preview.join(", ")}, and ${remaining} more.`
    : `Saved credential sites: ${preview.join(", ")}.`;
}

function appendToolNote(output: string, note: string): string {
  return output.startsWith("data:image/") ? output : `${output}\n${note}`;
}

function stop() {
  activeRunAbortController?.abort();
  void call({ type: "CANCEL_ACTIVE_ACTIONS" }).catch(() => undefined);
  setStatus("Stopping...", "working");
}

function setStatus(text: string, kind: "" | "working" | "error" = "") {
  statusText.textContent = text;
  statusDot.className = `dot${kind ? ` ${kind}` : ""}`;
}

function emitTimelineEvent(event: AgentEvent) {
  timeline.handle(event);
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.errors[0] ?? error.message;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Something went wrong.";
}

function isStoppedError(error: unknown): boolean {
  const message = getErrorMessage(error).toLowerCase();
  return message.includes("agent run stopped") || message.includes("aborted");
}

function getActionDetail(
  response: { detail?: string } | undefined,
  fallbackMessage: string,
): string {
  if (response?.detail && response.detail.trim()) {
    return response.detail;
  }

  throw new Error(fallbackMessage);
}

function getFriendlyProfileErrorMessage(error: unknown): string {
  const message = getErrorMessage(error);
  if (error instanceof ApiError && error.isAuthError) {
    return "Your session has expired. Please log in again to continue.";
  }
  if (message.toLowerCase().includes("network")) {
    return "We could not reach the server while saving your profile. Check the backend connection and try again.";
  }

  return `We could not save your personal profile right now. ${message}`;
}

function getFriendlyCredentialErrorMessage(error: unknown): string {
  const message = getErrorMessage(error);
  const normalized = message.toLowerCase();

  if (error instanceof ApiError && error.isAuthError) {
    return "Your session has expired. Please log in again to continue.";
  }

  if (normalized.includes("409") || normalized.includes("already")) {
    return "This credential could not be saved because a conflicting record already exists. Review the details and try again.";
  }

  if (normalized.includes("validation")) {
    return "Some credential details are incomplete or invalid. Review the form and try again.";
  }

  if (normalized.includes("network")) {
    return "We could not reach the server while saving this credential. Check the backend connection and try again.";
  }

  return `We could not complete the credential request right now. ${message}`;
}

function showFeedback(element: HTMLElement, kind: "success" | "error", message: string) {
  element.textContent = message;
  element.className = `feedback-banner ${kind}`;
}

function clearFeedback(element: HTMLElement) {
  element.textContent = "";
  element.className = "feedback-banner hidden";
}

async function handleAuthFailure(error: unknown): Promise<boolean> {
  if (!(error instanceof ApiError) || !error.isAuthError) {
    return false;
  }

  stop();
  await clearAuthSession();
  authSession = null;
  settingsLoaded = false;
  loadingSettings = false;
  profile = null;
  credentials = [];
  providers = [];
  editingCredentialId = null;
  closeSettings();
  setAuthMode("login");
  renderAuthState();
  clearFeedback(profileFeedback);
  clearFeedback(credentialFeedback);
  setStatus("Your session expired. Please log in again.", "error");
  return true;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[character] as string));
}

void init();
