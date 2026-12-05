import { config } from "./config.js";

let loading = null;
let widgetId = null;
let pending = false;

function loadTurnstile() {
  if (window.turnstile) {
    return Promise.resolve(window.turnstile);
  }

  if (loading) return loading;

  loading = new Promise((resolve, reject) => {
    const script = document.createElement("script");

    const timeout = setTimeout(() => {
      script.remove();
      reject(new Error("TURNSTILE_LOAD_TIMEOUT"));
    }, 15000);

    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

    script.async = true;

    script.onload = () => {
      clearTimeout(timeout);

      if (window.turnstile) {
        resolve(window.turnstile);
      } else {
        script.remove();
        reject(new Error("TURNSTILE_UNAVAILABLE"));
      }
    };

    script.onerror = () => {
      clearTimeout(timeout);
      script.remove();
      reject(new Error("TURNSTILE_LOAD_FAILED"));
    };

    document.head.appendChild(script);
  }).catch(error => {
    loading = null;
    throw error;
  });

  return loading;
}

function getCaptchaLanguage() {
  const selected =
    document.getElementById("languageSelect")?.value;

  const supported = new Set([
    "en", "es", "pt", "tr", "it",
    "fr", "de", "ar", "ru"
  ]);

  if (selected === "pt") return "pt-br";

  return supported.has(selected)
    ? selected
    : "auto";
}

export async function requestCaptchaToken() {
  if (pending) {
    throw new Error("TURNSTILE_BUSY");
  }

  pending = true;

  const container =
    document.getElementById("turnstileContainer");

  try {
    if (!container || !config.turnstileSiteKey) {
      throw new Error("TURNSTILE_NOT_CONFIGURED");
    }

    const turnstile = await loadTurnstile();

    container.hidden = false;

    return await new Promise((resolve, reject) => {
      let settled = false;

      const finish = (error, token) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);

        if (error) {
          reject(error);
        } else {
          resolve(token);
        }
      };

      const timeout = setTimeout(() => {
        finish(new Error("TURNSTILE_TIMEOUT"));
      }, 120000);

      try {
        widgetId = turnstile.render(container, {
          sitekey: config.turnstileSiteKey,
          theme: "auto",
          language: getCaptchaLanguage(),
          size: container.clientWidth < 300
            ? "compact"
            : "flexible",
          action: "password_recovery",
          appearance: "interaction-only",
          retry: "never",

          callback: token => {
            if (!token) {
              finish(new Error("TURNSTILE_EMPTY_TOKEN"));
              return;
            }

            finish(null, token);
          },

          "error-callback": () => {
            finish(new Error("TURNSTILE_FAILED"));
          },

          "expired-callback": () => {
            finish(new Error("TURNSTILE_EXPIRED"));
          },

          "timeout-callback": () => {
            finish(new Error("TURNSTILE_TIMEOUT"));
          }
        });
      } catch (error) {
        finish(error);
      }
    });

  } finally {
    try {
      if (widgetId !== null && window.turnstile) {
        window.turnstile.remove(widgetId);
      }
    } finally {
      widgetId = null;
      pending = false;

      if (container) {
        container.hidden = true;
      }
    }
  }
}
