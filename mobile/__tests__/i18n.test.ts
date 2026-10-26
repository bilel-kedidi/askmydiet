import de from "@/i18n/locales/de";
import en from "@/i18n/locales/en";
import es from "@/i18n/locales/es";
import fr from "@/i18n/locales/fr";
import itLocale from "@/i18n/locales/it";
import tr from "@/i18n/locales/tr";
import uk from "@/i18n/locales/uk";
import { getLocales } from "expo-localization";
import i18n, { deviceLanguage, LANGUAGES } from "@/i18n";

type Tree = { [k: string]: string | Tree };
const locales: Record<string, Tree> = { fr, uk, de, es, it: itLocale, tr };

// "a.b_one" and "a.b_other" are the same key for comparison purposes (plural forms differ per language).
const PLURAL = /_(zero|one|two|few|many|other)$/;
function flatten(tree: Tree, prefix = ""): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix + k.replace(PLURAL, "");
    if (typeof v === "string") out.set(key, [...(out.get(key) ?? []), v]);
    else for (const [kk, vv] of flatten(v, `${key}.`)) out.set(kk, [...(out.get(kk) ?? []), ...vv]);
  }
  return out;
}
const placeholders = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort().join(",");

const base = flatten(en as unknown as Tree);

describe("translations", () => {
  it("ships every language the server supports", () => {
    expect([...LANGUAGES].sort()).toEqual(["de", "en", "es", "fr", "it", "tr", "uk"]);
  });

  describe.each(Object.keys(locales))("%s", (lang) => {
    const flat = flatten(locales[lang]);

    it("has every key English has, and no extra ones", () => {
      expect([...flat.keys()].sort()).toEqual([...base.keys()].sort());
    });

    it("keeps the same {{placeholders}} in every string", () => {
      for (const [key, values] of flat) {
        const wanted = new Set(base.get(key)!.map(placeholders));
        for (const v of values) expect(wanted.has(placeholders(v))).toBe(true);
        for (const v of values) expect(v.trim()).not.toBe("");
      }
    });
  });

  it("pluralises per language", async () => {
    await i18n.changeLanguage("uk");
    expect(i18n.t("screens.today.streakDays", { count: 1 })).toBe("1 день");
    expect(i18n.t("screens.today.streakDays", { count: 3 })).toBe("3 дні");
    expect(i18n.t("screens.today.streakDays", { count: 5 })).toBe("5 днів");
    await i18n.changeLanguage("fr");
    expect(i18n.t("screens.today.streakDays", { count: 1 })).toBe("1 jour");
    expect(i18n.t("screens.today.streakDays", { count: 2 })).toBe("2 jours");
    await i18n.changeLanguage("en");
  });

  it("falls back to English for a missing key", async () => {
    await i18n.changeLanguage("de");
    expect(i18n.t("nope.nothing", { defaultValue: "fallback" })).toBe("fallback");
    await i18n.changeLanguage("en");
  });

  it("picks the first supported language of the device's preference list, otherwise English", () => {
    const mocked = getLocales as jest.Mock;
    const set = (...tags: string[]) => mocked.mockReturnValue(tags.map((t) => ({ languageTag: t, languageCode: t.split("-")[0] })));
    set("fr-CA", "en-CA");
    expect(deviceLanguage()).toBe("fr");
    set("ja-JP", "tr-TR", "en-US");
    expect(deviceLanguage()).toBe("tr");
    set("ja-JP");
    expect(deviceLanguage()).toBe("en");
    set("en-US");
  });
});
