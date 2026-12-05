import { config } from "./config.js";
import {
  resolveLanguage,
  getCaptchaStrings
} from "./mobile-captcha-i18n.js?v=bdbd22049df4";

const params = new URLSearchParams(location.search);

const actions = new Set([
  "login",
  "register",
  "anonymous",
  "password_recovery",
  "resend_confirmation",
  "delete_account"
]);

const action = params.get("action");
const requestId = params.get("request");
const language = resolveLanguage(params.get("lang"));
const strings = getCaptchaStrings(language);

const themeParam = params.get("theme");
const theme = ["light", "dark"].includes(themeParam)
  ? themeParam
  : "auto";

const container =
  document.getElementById("turnstileContainer");

const status =
  document.getElementById("captchaStatus");

const errorBox =
  document.getElementById("captchaError");

let finished = false;
let widgetId = null;
let timeout = null;

if (theme !== "auto") {
  document.documentElement.dataset.theme = theme;
}

document.documentElement.lang = language;
document.documentElement.dir =
  language === "ar" ? "rtl" : "ltr";

document.getElementById("captchaTitle")
  .textContent = strings.title;

document.getElementById("captchaDescription")
  .textContent = strings.description;

status.textContent = strings.loading;

function cleanup() {
  clearTimeout(timeout);

  try {
    if (widgetId !== null && window.turnstile) {
      window.turnstile.remove(widgetId);
    }
  } catch (_) {
    // Cleanup must not override the result.
  }

  widgetId = null;
  container.hidden = true;
}

function finish(error, token = null) {
  if (finished) return;
  finished = true;

  document.getElementById("captchaLoader").hidden = true;

  cleanup();

  if (error) {
    status.hidden = true;
    errorBox.textContent = strings.error;
    errorBox.hidden = false;
  } else {
    status.textContent = strings.success;
  }

  // The native application will retrieve this result
  // only after validating the trusted page origin.
  let result = {
    version: 1,
    requestId,
    action,
    status: error ? "error" : "success",
    ...(error ? { error } : { token })
  };

  const resultTimeout = setTimeout(() => {
    result = null;
  }, 30000);

  window.BlockPilotCaptcha = Object.freeze({
    takeResult() {
      clearTimeout(resultTimeout);
      const value = result;
      result = null;
      return value;
    }
  });
}

function renderCaptcha() {
  if (finished) return;

  try {
    container.hidden = false;

    widgetId = window.turnstile.render(container, {
      sitekey: config.turnstileSiteKey,
      action,
      theme,
      language: language === "pt"
        ? "pt-br"
        : language,
      size: container.clientWidth < 300
        ? "compact"
        : "flexible",
      appearance: "interaction-only",
      retry: "never",

      callback(token) {
        if (typeof token !== "string" ||
            token.length === 0 ||
            token.length > 2048) {
          finish("INVALID_TOKEN");
          return;
        }

        finish(null, token);
      },

      "error-callback": () =>
        finish("CHALLENGE_FAILED"),

      "expired-callback": () =>
        finish("CHALLENGE_EXPIRED"),

      "timeout-callback": () =>
        finish("CHALLENGE_TIMEOUT")
    });

    if (finished) cleanup();

  } catch (_) {
    finish("RENDER_FAILED");
  }
}

function initialize() {
  if (!actions.has(action) ||
      !requestId ||
      !/^[a-f0-9]{32}$/.test(requestId) ||
      !config.turnstileSiteKey) {
    finish("INVALID_REQUEST");
    return;
  }

  timeout = setTimeout(
    () => finish("SERVICE_LOAD_TIMEOUT"),
    15000
  );

  const script = document.createElement("script");

  script.src =
    "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

  script.async = true;

  script.onload = () => {
    if (finished) return;

    if (!window.turnstile) {
      finish("SERVICE_UNAVAILABLE");
      return;
    }

    clearTimeout(timeout);

    timeout = setTimeout(
      () => finish("VERIFICATION_TIMEOUT"),
      120000
    );

    try {
      renderCaptcha();
    } catch (_) {
      finish("INITIALIZATION_FAILED");
    }
  };

  script.onerror = () =>
    finish("CONNECTION_FAILED");

  document.head.appendChild(script);
}

window.addEventListener("pagehide", () => {
  finished = true;
  cleanup();

  window.BlockPilotCaptcha?.takeResult();
  delete window.BlockPilotCaptcha;
}, { once: true });

initialize();
