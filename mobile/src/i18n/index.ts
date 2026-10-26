import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import de from "./locales/de";
import en from "./locales/en";
import es from "./locales/es";
import fr from "./locales/fr";
import it from "./locales/it";
import tr from "./locales/tr";
import uk from "./locales/uk";

export const LANGUAGES = ["en", "fr", "uk", "de", "es", "it", "tr"] as const;
export type Language = (typeof LANGUAGES)[number];

/** The device's language reduced to one we ship ("fr-CA" -> "fr"); anything else is English. */
export function deviceLanguage(): Language {
  const tag = (Intl.DateTimeFormat().resolvedOptions().locale || "en").replace("_", "-").split("-")[0].toLowerCase();
  return (LANGUAGES as readonly string[]).includes(tag) ? (tag as Language) : "en";
}

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, fr: { translation: fr }, uk: { translation: uk }, de: { translation: de }, es: { translation: es }, it: { translation: it }, tr: { translation: tr } },
  lng: deviceLanguage(),
  fallbackLng: "en",
  interpolation: { escapeValue: false },
  returnNull: false,
  initAsync: false,
});

export const t = i18n.t.bind(i18n);
export default i18n;
