const translations = {
  en: [
    "Security verification",
    "We are verifying your request.",
    "Please wait...",
    "Security verification completed.",
    "Security verification failed. Please try again."
  ],
  es: [
    "Verificación de seguridad",
    "Estamos verificando tu solicitud.",
    "Espera un momento...",
    "Verificación de seguridad completada.",
    "No se pudo completar la verificación. Inténtalo nuevamente."
  ],
  pt: [
    "Verificação de segurança",
    "Estamos verificando sua solicitação.",
    "Aguarde...",
    "Verificação de segurança concluída.",
    "Não foi possível concluir a verificação. Tente novamente."
  ],
  tr: [
    "Güvenlik doğrulaması",
    "İsteğiniz doğrulanıyor.",
    "Lütfen bekleyin...",
    "Güvenlik doğrulaması tamamlandı.",
    "Doğrulama başarısız. Lütfen tekrar deneyin."
  ],
  it: [
    "Verifica di sicurezza",
    "Stiamo verificando la tua richiesta.",
    "Attendi...",
    "Verifica di sicurezza completata.",
    "Verifica non riuscita. Riprova."
  ],
  fr: [
    "Vérification de sécurité",
    "Nous vérifions votre demande.",
    "Veuillez patienter...",
    "Vérification de sécurité terminée.",
    "La vérification a échoué. Veuillez réessayer."
  ],
  de: [
    "Sicherheitsüberprüfung",
    "Wir überprüfen Ihre Anfrage.",
    "Bitte warten...",
    "Sicherheitsüberprüfung abgeschlossen.",
    "Überprüfung fehlgeschlagen. Bitte erneut versuchen."
  ],
  ar: [
    "التحقق الأمني",
    "نحن نتحقق من طلبك.",
    "يرجى الانتظار...",
    "اكتمل التحقق الأمني.",
    "تعذر إكمال التحقق. يرجى المحاولة مرة أخرى."
  ],
  ru: [
    "Проверка безопасности",
    "Мы проверяем ваш запрос.",
    "Пожалуйста, подождите...",
    "Проверка безопасности завершена.",
    "Не удалось пройти проверку. Попробуйте ещё раз."
  ]
};

export function resolveLanguage(value) {
  const requested = String(value || "")
    .toLowerCase().split("-")[0];

  if (Object.prototype.hasOwnProperty.call(translations, requested)) {
    return requested;
  }

  const system = (navigator.language || "en")
    .toLowerCase().split("-")[0];

  return Object.prototype.hasOwnProperty.call(translations, system)
    ? system
    : "en";
}

export function getCaptchaStrings(language) {
  const [title, description, loading, success, error] =
    translations[resolveLanguage(language)];

  return { title, description, loading, success, error };
}
