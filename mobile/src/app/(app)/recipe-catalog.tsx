import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState, type ComponentProps } from "react";
import { Pressable, Text as RNText, View } from "react-native";
import { useTranslation } from "react-i18next";

import { ApiError } from "@/api/client";
import { useCatalogRecipes, useGenerateRecipes, useRecipeCatalogEnabled, useRecipePreferences, useSaveRecipePreferences } from "@/api/hooks";
import type { MealType, RecipePreferences } from "@/api/types";
import { errorMessage } from "@/lib/forms";
import { Button, Card, ErrorText, QueryState, Screen, Text, TextField, spacing, useTheme } from "@/ui";
import { RecipeCard } from "@/ui/RecipeCard";

const DIETS = ["none", "vegetarian", "vegan", "pescatarian", "halal", "kosher"] as const;
const STYLES = ["keto", "paleo", "low_carb", "high_protein", "gluten_free", "eco"] as const;
const ALLERGENS = ["peanuts", "tree_nuts", "milk", "eggs", "gluten", "soy", "fish", "shellfish", "sesame"] as const;
const EQUIPMENT = ["oven", "stove", "microwave", "air_fryer", "blender"] as const;
const MINUTES = [15, 30, 45, 60, 90] as const;
const BUDGETS = ["low", "medium", "high"] as const;

type Icon = ComponentProps<typeof MaterialCommunityIcons>["name"];

// One line icon per option, in the same style as the rest of the app.
const ICONS = {
  diets: { none: "silverware-fork-knife", vegetarian: "leaf", vegan: "sprout", pescatarian: "fish", halal: "food-halal", kosher: "food-kosher" },
  styles: { keto: "food-steak", paleo: "bone", low_carb: "food-off", high_protein: "arm-flex", gluten_free: "barley-off", eco: "earth" },
  allergens: { peanuts: "peanut-outline", tree_nuts: "tree-outline", milk: "cow", eggs: "egg-outline", gluten: "barley", soy: "soy-sauce", fish: "fish", shellfish: "waves", sesame: "seed-outline" },
  equipment: { oven: "toaster-oven", stove: "stove", microwave: "microwave", air_fryer: "fan", blender: "blender" },
  minutes: { 15: "flash", 30: "timer-outline", 45: "clock-outline", 60: "timer-sand", 90: "pot-steam" },
  budgets: { low: "cash", medium: "cash-multiple", high: "diamond-stone" },
  household: { 1: "account", 2: "account-multiple", 3: "account-group", 4: "account-group", 5: "account-group", 6: "account-group" },
} satisfies Record<string, Record<string | number, Icon>>;

type Tile = { value: string; label: string; icon: Icon };

/** Picture (icon) tiles, three to a row. Pick one (single) or several (multi). */
function Tiles({ label, items, selected, onPick }: { label?: string; items: Tile[]; selected: string[]; onPick: (v: string) => void }) {
  const t = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      {label ? <Text variant="caption">{label}</Text> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {items.map((i) => {
          const on = selected.includes(i.value);
          return (
            <Pressable key={i.value} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={i.label} onPress={() => onPick(i.value)}
              style={{ width: "31.5%", alignItems: "center", gap: 6, paddingVertical: 14, paddingHorizontal: 6, borderRadius: 16, borderWidth: 1.5, borderColor: on ? t.selectedBorder : t.border, backgroundColor: on ? t.tint : t.card }}>
              <MaterialCommunityIcons name={i.icon} size={34} color={(on ? t.primary : t.muted) as string} accessible={false} />
              <RNText style={{ color: t.text, fontWeight: on ? "700" : "500", textAlign: "center", fontSize: 14 }}>{i.label}</RNText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const STEPS = ["country", "diet", "allergens", "excluded", "kitchen", "style"] as const;

/** One question at a time, with a progress bar. Optional questions turn "Next" into "Skip" while nothing is chosen. */
function Setup({ initial, onDone }: { initial: RecipePreferences; onDone: () => void }) {
  const { t: tr } = useTranslation();
  const t = useTheme();
  const save = useSaveRecipePreferences();
  const [step, setStep] = useState(0);
  const [p, setP] = useState<RecipePreferences>(initial);
  const [excluded, setExcluded] = useState(initial.excluded_foods.join(", "));
  const toggle = (key: "allergens" | "equipment" | "styles") => (v: string) => setP((c) => ({ ...c, [key]: c[key].includes(v) ? c[key].filter((x) => x !== v) : [...c[key], v] }));

  const name = STEPS[step];
  const last = step === STEPS.length - 1;
  const canGo = name !== "country" || (p.country ?? "").trim().length > 0;
  const optionalEmpty = (name === "allergens" && p.allergens.length === 0) || (name === "excluded" && excluded.trim() === "");

  const submit = () =>
    save.mutate(
      { ...p, country: (p.country ?? "").trim(), excluded_foods: excluded.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean) },
      { onSuccess: onDone },
    );

  return (
    <>
      <View style={{ flexDirection: "row", gap: 4 }} accessibilityLabel={tr("recipeCatalog.stepOf", { n: step + 1, total: STEPS.length })}>
        {STEPS.map((s, i) => <View key={s} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? t.primary : t.border }} />)}
      </View>
      <Text variant="caption">{tr("recipeCatalog.stepOf", { n: step + 1, total: STEPS.length })}</Text>
      <Text variant="title">{tr(`recipeCatalog.questions.${name}`)}</Text>
      {name === "country" || name === "allergens" || name === "excluded" ? <Text muted>{tr(`recipeCatalog.why.${name}`)}</Text> : null}

      {name === "country" ? (
        <TextField label={tr("recipeCatalog.country")} placeholder={tr("recipeCatalog.countryHint")} value={p.country ?? ""} onChangeText={(v) => setP({ ...p, country: v })} autoCapitalize="words" autoFocus />
      ) : null}
      {name === "diet" ? (
        <>
          <Tiles selected={[p.diet]} onPick={(v) => setP({ ...p, diet: v as RecipePreferences["diet"] })} items={DIETS.map((d) => ({ value: d, label: tr(`recipeCatalog.diets.${d}`), icon: ICONS.diets[d] }))} />
          <Tiles label={tr("recipeCatalog.styleLabel")} selected={p.styles} onPick={toggle("styles")} items={STYLES.map((x) => ({ value: x, label: tr(`recipeCatalog.styleItems.${x}`), icon: ICONS.styles[x] }))} />
        </>
      ) : null}
      {name === "allergens" ? (
        <Tiles selected={p.allergens} onPick={toggle("allergens")} items={ALLERGENS.map((a) => ({ value: a, label: tr(`recipeCatalog.allergenItems.${a}`), icon: ICONS.allergens[a] }))} />
      ) : null}
      {name === "excluded" ? (
        <TextField label={tr("recipeCatalog.excluded")} placeholder={tr("recipeCatalog.excludedHint")} value={excluded} onChangeText={setExcluded} autoCapitalize="none" />
      ) : null}
      {name === "kitchen" ? (
        <Tiles selected={p.equipment} onPick={toggle("equipment")} items={EQUIPMENT.map((e) => ({ value: e, label: tr(`recipeCatalog.equipmentItems.${e}`), icon: ICONS.equipment[e] }))} />
      ) : null}
      {name === "style" ? (
        <>
          <Tiles label={tr("recipeCatalog.time")} selected={[String(p.max_minutes)]} onPick={(v) => setP({ ...p, max_minutes: Number(v) })} items={MINUTES.map((m) => ({ value: String(m), label: tr("recipeCatalog.minutes", { n: m }), icon: ICONS.minutes[m] }))} />
          <Tiles label={tr("recipeCatalog.budget")} selected={[p.budget]} onPick={(v) => setP({ ...p, budget: v as RecipePreferences["budget"] })} items={BUDGETS.map((b) => ({ value: b, label: tr(`recipeCatalog.budgets.${b}`), icon: ICONS.budgets[b] }))} />
          <Tiles label={tr("recipeCatalog.household")} selected={[String(p.household)]} onPick={(v) => setP({ ...p, household: Number(v) })} items={([1, 2, 3, 4, 5, 6] as const).map((n) => ({ value: String(n), label: String(n), icon: ICONS.household[n] }))} />
        </>
      ) : null}

      {save.error ? <ErrorText>{errorMessage(save.error)}</ErrorText> : null}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        {step > 0 ? <View style={{ flex: 1 }}><Button title={tr("recipeCatalog.back")} variant="secondary" onPress={() => setStep(step - 1)} /></View> : null}
        <View style={{ flex: 2 }}>
          {last
            ? <Button title={save.isPending ? tr("recipeCatalog.saving") : tr("recipeCatalog.save")} onPress={submit} loading={save.isPending} disabled={!canGo} />
            : <Button title={optionalEmpty ? tr("recipeCatalog.skip") : tr("recipeCatalog.next")} onPress={() => setStep(step + 1)} disabled={!canGo} />}
        </View>
      </View>
    </>
  );
}

const MEAL_TYPES: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

export default function RecipeCatalog() {
  const { t: tr } = useTranslation();
  const enabled = useRecipeCatalogEnabled();
  const prefs = useRecipePreferences(enabled);
  const recipes = useCatalogRecipes(enabled && prefs.data?.configured === true);
  const generate = useGenerateRecipes();
  const [editing, setEditing] = useState(false);

  // The flag is checked on the server too; this only keeps a stale link from showing an empty screen.
  if (!enabled) return <Screen><Text muted>{tr("recipes.notFound")}</Text></Screen>;

  const limitMessage = (e: unknown) =>
    e instanceof ApiError && e.code === "rate_limited" ? `${tr("recipeCatalog.limit")}${e.upgradeRequired ? ` ${tr("recipeCatalog.limitUpgrade")}` : ""}` : e instanceof ApiError && e.status >= 500 ? tr("recipeCatalog.failed") : errorMessage(e);

  const all = recipes.data?.data ?? [];
  const busyType = generate.isPending ? (generate.variables?.meal_type ?? "all") : null;

  return (
    <Screen>
      <QueryState loading={prefs.isPending} error={prefs.error} onRetry={prefs.refetch} />
      {prefs.data && (!prefs.data.configured || editing) ? (
        <Setup initial={prefs.data.preferences} onDone={() => setEditing(false)} />
      ) : prefs.data ? (
        <>
          <Text muted>{tr("recipeCatalog.intro")}</Text>
          {generate.error ? <ErrorText>{limitMessage(generate.error)}</ErrorText> : null}
          {generate.data && generate.data.dropped > 0 ? <Text variant="caption">{tr("recipeCatalog.dropped")}</Text> : null}
          <QueryState loading={recipes.isPending} error={recipes.error} onRetry={recipes.refetch} />
          {recipes.data && all.length === 0 ? (
            <>
              <Text muted>{tr("recipeCatalog.empty")}</Text>
              <Button title={busyType === "all" ? tr("recipeCatalog.generating") : tr("recipeCatalog.generate")} onPress={() => generate.mutate()} loading={busyType === "all"} disabled={generate.isPending} />
            </>
          ) : null}
          {all.length > 0 ? MEAL_TYPES.map((type) => {
            const list = all.filter((r) => r.meal_type === type);
            return (
              <View key={type} style={{ gap: spacing.sm }}>
                <Text variant="heading">{tr(`screens.mealType.${type}`)} · {list.length}</Text>
                {list.map((r) => <RecipeCard key={r.id} recipe={r} />)}
                <Button
                  title={busyType === type ? tr("recipeCatalog.generating") : list.length ? tr("recipeCatalog.more") : tr("recipeCatalog.generate")}
                  variant="secondary" onPress={() => generate.mutate({ meal_type: type })} loading={busyType === type} disabled={generate.isPending}
                />
              </View>
            );
          }) : null}
          {all.length > 0 ? <Card><Text variant="caption">{tr("recipeCatalog.check")}</Text></Card> : null}
          <Button title={tr("recipeCatalog.edit")} variant="secondary" onPress={() => setEditing(true)} />
        </>
      ) : null}
    </Screen>
  );
}
