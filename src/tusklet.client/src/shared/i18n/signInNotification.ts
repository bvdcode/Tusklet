import { createInstance } from "i18next";
import {
  isLanguagePreference,
  languages,
  resolveLanguage,
} from "./languagePreference";
import type en from "./locales/en.json";

const messages = import.meta.glob<typeof en.notification>("./locales/*.json", {
  eager: true,
  import: "notification",
});
const translator = createInstance();
void translator.init({
  initAsync: false,
  fallbackLng: "en",
  resources: Object.fromEntries(
    languages.map((language) => [
      language,
      { translation: messages[`./locales/${language}.json`] },
    ]),
  ),
  interpolation: { escapeValue: false },
});

export function signInNotification(payload: object) {
  if (
    !("type" in payload) ||
    payload.type !== "signIn" ||
    !("language" in payload) ||
    typeof payload.language !== "string" ||
    !isLanguagePreference(payload.language) ||
    !("occurredAt" in payload) ||
    typeof payload.occurredAt !== "string"
  ) {
    return null;
  }
  const time = Date.parse(payload.occurredAt);
  if (!Number.isFinite(time)) {
    return null;
  }
  const language = resolveLanguage(payload.language);
  const t = translator.getFixedT(language);
  const date = new Intl.DateTimeFormat(language, {
    dateStyle: "short",
    timeStyle: "short",
  }).format(time);
  return {
    title: t("signInTitle"),
    options: {
      body: t("signInBody", { date }),
      lang: language,
      icon: "/icons/tusklet-192.png",
      tag: "sign-in",
    },
  };
}
