import { config } from "./config.js";
import { requestCaptchaToken } from "./turnstile.js";

import { createClient } from
  "@supabase/supabase-js";

const supabase = createClient(
  config.supabaseUrl,
  config.supabaseKey,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  }
);

const $ = id => document.getElementById(id);

const t = key =>
  window.BlockPilotI18n?.t(key) || key;

const params = new URLSearchParams(
  window.location.hash.substring(1)
);

let tokenHash = params.get("token_hash");
const tokenType = params.get("type");

let recoveryVerified = false;
let recoverySessionExpiresAt = 0;

function activateRecoverySession() {
  recoveryVerified = true;

  recoverySessionExpiresAt =
    Date.now() + 300000;
}

async function expireRecoverySession() {
  recoveryVerified = false;
  recoverySessionExpiresAt = 0;

  if ($("password")) {
    $("password").value = "";
  }

  if ($("confirmPassword")) {
    $("confirmPassword").value = "";
  }

  showElement("resetForm", false);
  showMessage("sessionExpired");

  try {
    await supabase.auth.signOut({
      scope: "local"
    });
  } catch {
    // Temporary session cleanup.
  }
}
let busy = false;

function clearUrl() {
  window.history.replaceState(
    null,
    "",
    window.location.pathname
  );
}

clearUrl();

function showMessage(key, type = "error") {
  const message = $("message");

  if (!message) return;

  message.dataset.i18n = key;
  message.textContent = t(key);
  message.className = `message ${type}`;
  message.hidden = false;
}

function hideMessage() {
  if ($("message")) {
    $("message").hidden = true;
  }
}

function showElement(id, visible) {
  const element = $(id);

  if (element) {
    element.hidden = !visible;
  }
}

function setBusy(button, value) {
  busy = value;

  if (!button) return;

  if (!button.dataset.originalKey) {
    button.dataset.originalKey =
      button.dataset.i18n;
  }

  button.disabled = value;

  button.dataset.i18n = value
    ? "loading"
    : button.dataset.originalKey;

  button.textContent = t(
    button.dataset.i18n
  );
}

function validToken(expectedType) {
  return Boolean(
    tokenHash &&
    tokenType === expectedType
  );
}

async function verifyRecoveryLink() {
  if (busy) return;

  const button = $("verifyLink");

  if (!validToken("recovery")) {
    showMessage("invalidLink");
    return;
  }

  setBusy(button, true);
  hideMessage();

  try {
    const { data, error } =
      await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: "recovery"
      });

    if (error || !data.session) {
      showMessage("invalidLink");
      return;
    }

    tokenHash = null;
    activateRecoverySession();

    showElement("verifyLink", false);
    showElement("resetForm", true);

  } catch {
    showMessage("connectionError");
  } finally {
    setBusy(button, false);
  }
}

async function updatePassword(event) {
  event.preventDefault();

  if (busy) return;

  if (!recoveryVerified ||
      Date.now() >= recoverySessionExpiresAt) {
    await expireRecoverySession();
    return;
  }

  const password = $("password").value;
  const confirmation =
    $("confirmPassword").value;

  if (password.length <
      config.minimumPasswordLength) {
    showMessage("passwordTooShort");
    return;
  }

  if (password !== confirmation) {
    showMessage("passwordMismatch");
    return;
  }

  const button = $("submitPassword");

  setBusy(button, true);
  hideMessage();

  try {
    const { data } =
      await supabase.auth.getSession();

    if (!data.session) {
      recoveryVerified = false;
      showMessage("sessionExpired");
      return;
    }

    const { error } =
      await supabase.auth.updateUser({
        password
      });

    if (error) {
      showMessage("connectionError");
      return;
    }

    recoveryVerified = false;

    $("password").value = "";
    $("confirmPassword").value = "";

    showElement("resetForm", false);
    showElement("verifyLink", false);
    showElement("verificationPanel", false);

    document.querySelectorAll(
      '[data-i18n="resetPassword"], [data-i18n="resetDescription"]'
    ).forEach(element => {
      element.hidden = true;
    });

    hideMessage();
    showElement("successPanel", true);

    const successPanel = $("successPanel");
    if (successPanel) {
      successPanel.setAttribute("role", "status");
      successPanel.setAttribute("aria-live", "polite");
    }

    try {
      await supabase.auth.signOut({
        scope: "local"
      });
    } catch {
      // The password has already been updated.
    }

  } catch {
    showMessage("connectionError");
  } finally {
    setBusy(button, false);
  }
}

async function confirmEmail() {
  if (busy) return;

  const button = $("verifyEmail");

  if (!validToken("email")) {
    showMessage("invalidLink");
    return;
  }

  setBusy(button, true);
  hideMessage();

  try {
    const { data, error } =
      await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: "email"
      });

    if (error || !data.user) {
      showMessage("invalidLink");
      return;
    }

    tokenHash = null;

    showElement("verificationPanel", false);
    showElement("successPanel", true);

    hideMessage();

    try {
      await supabase.auth.signOut({
        scope: "local"
      });
    } catch {
      // Email verification has already succeeded.
    }

  } catch {
    showMessage("connectionError");
  } finally {
    setBusy(button, false);
  }
}


async function confirmEmailChange() {
  if (busy) return;

  const button = $("confirmEmailChange");

  if (!validToken("email_change")) {
    showMessage("invalidLink");
    return;
  }

  setBusy(button, true);
  hideMessage();

  try {
    const { data, error } =
      await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: "email_change"
      });

    if (error) {
      showMessage("invalidLink");
      return;
    }

    tokenHash = null;

    let completed = false;

    if (data.session?.access_token) {
      try {
        const result =
          await supabase.auth.getUser();

        const user = result.data?.user;

        completed = Boolean(
          !result.error &&
          user?.email &&
          user?.email_confirmed_at &&
          !user?.new_email
        );
      } finally {
        try {
          await supabase.auth.signOut({
            scope: "local"
          });
        } catch {
          // Temporary session cleanup.
        }
      }
    }

    showElement("verificationPanel", false);

    if (completed) {
      showElement("pendingPanel", false);
      showElement("successPanel", true);
    } else {
      showElement("successPanel", false);
      showElement("pendingPanel", true);
    }

  } catch {
    showMessage("connectionError");
  } finally {
    setBusy(button, false);

    if (!tokenHash && button) {
      button.disabled = true;
    }
  }
}


let recoveryEmail = null;
let resendAvailableAt = 0;
let codeExpiresAt = 0;

function refreshCodeControls() {
  if (!$("codeForm")) return;

  const now = Date.now();

  const waiting = now < resendAvailableAt;

  const active = Boolean(
    recoveryEmail &&
    now < codeExpiresAt
  );

  $("sendCode").disabled =
    busy || waiting || Boolean(recoveryEmail);

  const resendButton = $("resendCode");

  resendButton.disabled =
    busy || waiting || !recoveryEmail;

  const remaining = Math.max(
    0,
    Math.ceil((resendAvailableAt - now) / 1000)
  );

  const countdown = $("resendCountdown");

  if (countdown) {
    countdown.hidden = !waiting;
    countdown.textContent = waiting
      ? `(${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")})`
      : "";
  }

  $("verifyCode").disabled =
    busy;

  $("recoveryEmail").readOnly =
    busy || Boolean(recoveryEmail);

  $("securityCode").disabled =
    busy;

  const notice = $("expirationNotice");

  if (notice) {
    notice.hidden = !recoveryEmail;

    if (active) {
      const seconds = Math.ceil(
        (codeExpiresAt - now) / 1000
      );

      const minutes = Math.floor(seconds / 60);

      const remainder = String(
        seconds % 60
      ).padStart(2, "0");

      notice.textContent =
        `${t("codeExpires")} ${minutes}:${remainder}`;
    } else {
      notice.textContent = t("invalidCode");
    }
  }
}

async function sendRecoveryCode() {
  if (busy || Date.now() < resendAvailableAt) {
    return;
  }

  const input = $("recoveryEmail");

  if (!input.reportValidity()) return;

  const email = input.value.trim();

  const button = recoveryEmail
    ? $("resendCode")
    : $("sendCode");

  setBusy(button, true);
  hideMessage();
  refreshCodeControls();

  try {
    let captchaToken;

    try {
      captchaToken = await requestCaptchaToken();
    } catch {
      showMessage("captchaError");
      return;
    }

    const { error } =
      await supabase.auth.resetPasswordForEmail(
        email,
        {
          captchaToken,
          redirectTo:
            config.portalUrl + "reset-password.html"
        }
      );

    if (error) {
      showMessage(
        error.status === 429
          ? "tooManyAttempts"
          : "connectionError"
      );
      return;
    }

    recoveryEmail = email;

    resendAvailableAt =
      Date.now() + config.resendCooldown * 1000;

    codeExpiresAt =
      Date.now() + config.securityCodeExpiration * 1000;

    $("securityCode").value = "";

    showMessage("codeSent", "success");

  } catch {
    showMessage("connectionError");
  } finally {
    setBusy(button, false);
    refreshCodeControls();
  }
}

async function verifyRecoveryCode(event) {
  event.preventDefault();

  if (busy) return;

  const input = $("recoveryEmail");

  if (!input.reportValidity()) return;

  const email = input.value.trim();

  const code = $("securityCode").value.trim();

  if (!/^[0-9]{6}$/.test(code)) {
    showMessage("invalidCode");
    return;
  }

  const button = $("verifyCode");

  setBusy(button, true);
  hideMessage();
  refreshCodeControls();

  try {
    const { data, error } =
      await supabase.auth.verifyOtp({
        email: email,
        token: code,
        type: "recovery"
      });

    if (error || !data.session) {
      showMessage(
        error?.status === 429
          ? "tooManyAttempts"
          : "invalidCode"
      );
      return;
    }

    activateRecoverySession();
    recoveryEmail = null;
    codeExpiresAt = 0;

    $("securityCode").value = "";
    $("recoveryEmail").value = "";

    showElement("verificationPanel", false);
    showElement("resetForm", true);

  } catch {
    showMessage("connectionError");
  } finally {
    setBusy(button, false);
    refreshCodeControls();
  }
}

function initializePasswordToggles() {
  document.querySelectorAll(
    ".password-toggle"
  ).forEach(button => {
    button.addEventListener("click", () => {
      const input = $(button.dataset.target);

      if (!input) return;

      const visible = input.type === "password";

      input.type = visible
        ? "text"
        : "password";

      button.dataset.i18n = visible
        ? "hide"
        : "show";

      button.textContent = t(
        button.dataset.i18n
      );
    });
  });
}

function initialize() {
  initializePasswordToggles();

  if ($("resetForm")) {
    window.setInterval(() => {
      if (
        !busy &&
        recoveryVerified &&
        Date.now() >= recoverySessionExpiresAt
      ) {
        expireRecoverySession();
      }
    }, 1000);
  }

  $("verifyLink")?.addEventListener(
    "click",
    verifyRecoveryLink
  );

  $("resetForm")?.addEventListener(
    "submit",
    updatePassword
  );

  $("verifyEmail")?.addEventListener(
    "click",
    confirmEmail
  );

  if ($("verifyLink") &&
      !validToken("recovery")) {
    $("verifyLink").disabled = true;
    showMessage("invalidLink");
  }

  if ($("verifyEmail") &&
      !validToken("email")) {
    $("verifyEmail").disabled = true;
    showMessage("invalidLink");
  }

  if ($("confirmEmailChange")) {
    $("confirmEmailChange").addEventListener(
      "click",
      confirmEmailChange
    );

    if (!validToken("email_change")) {
      $("confirmEmailChange").disabled = true;
      showMessage("invalidLink");
    }
  }

  if ($("codeForm")) {
    $("sendCode").addEventListener(
      "click",
      sendRecoveryCode
    );

    $("resendCode").addEventListener(
      "click",
      sendRecoveryCode
    );

    $("codeForm").addEventListener(
      "submit",
      verifyRecoveryCode
    );

    refreshCodeControls();

    window.setInterval(
      refreshCodeControls,
      1000
    );
  }
}

initialize();
