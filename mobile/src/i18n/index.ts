import { getLocales } from "expo-localization";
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

/**
 * The first of the user's preferred languages that we ship ("fr-CA" -> "fr"), else English. Read from the system's
 * preference list rather than Intl: iOS only reports a language through Intl when the app declares it in
 * CFBundleLocalizations (see app.json), but the preference list is always available.
 */
export function deviceLanguage(): Language {
  for (const l of getLocales()) {
    const tag = (l.languageCode ?? l.languageTag.split(/[-_]/)[0] ?? "").toLowerCase();
    if ((LANGUAGES as readonly string[]).includes(tag)) return tag as Language;
  }
  return "en";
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
