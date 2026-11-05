import { useTranslation } from "react-i18next";
import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import { useDashboard, useMealsOn } from "@/api/hooks";
import type { MealLog } from "@/api/types";
import { toISODate } from "@/lib/dates";
import { Card, ProgressBar, QueryState, Row, Screen, Text, spacing, useTheme } from "@/ui";
import { AuthImage } from "@/ui/AuthImage";

const ORDER = ["breakfast", "lunch", "dinner", "snack"];
const grams = (n: number | null | undefined) => (n == null ? "–" : String(Math.round(n * 10) / 10));

// What was eaten on the chosen day (today by default), and how the protein / carbs / fat add up. Opened from the calories card on Today.
export default function Nutrition() {
  const { t: tr } = useTranslation();
  const theme = useTheme();
  const { date: dateParam } = useLocalSearchParams<{ date?: string }>();
  const date = dateParam || toISODate();
  const dash = useDashboard(dateParam || undefined);
  const meals = useMealsOn(date);
  const d = dash.data;
  const m = d?.macros;
  const colors = { protein: theme.primary, carbs: theme.warn, fat: "#3B82F6" }; // not red: fat is not "bad"
  const rows = (["protein", "carbs", "fat"] as const).map((k) => ({ key: k, g: m ? m[`${k}_g` as const] : 0, pct: m?.share_pct[k] ?? null }));
  const hasMacros = !!m && rows.some((r) => r.g > 0);
  const list = [...(meals.data?.data ?? [])].sort((a, b) => ORDER.indexOf(a.meal_type) - ORDER.indexOf(b.meal_type) || a.logged_at.localeCompare(b.logged_at));

  return (
    <Screen>
      <QueryState loading={dash.isPending || meals.isPending} error={dash.error ?? meals.error} onRetry={() => { void dash.refetch(); void meals.refetch(); }} />
      {d ? (
        <Card>
          <Text variant="heading">{tr("screens.today.calories")}</Text>
          <Text style={{ fontSize: 32, fontWeight: "700" }}>{d.calories.consumed}<Text muted> {tr("screens.kcal")}</Text></Text>
          {d.calories.target ? <Text muted>{tr("nutrition.ofTarget", { consumed: d.calories.consumed, target: d.calories.target })}</Text> : null}
        </Card>
      ) : null}

      {m ? (
        <Card>
          <Text variant="heading">{tr("nutrition.macros")}</Text>
          {hasMacros ? (
            <>
              {rows.map((r) => (
                <View key={r.key} style={{ gap: spacing.xs }}>
                  <Row>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flex: 1 }}>
                      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors[r.key] }} />
                      <Text>{tr(`nutrition.${r.key}`)}</Text>
                    </View>
                    <Text style={{ fontWeight: "600" }}>
                      {m.targets ? tr("nutrition.ofTarget_g", { eaten: grams(r.g), target: m.targets[`${r.key}_g` as const] }) : `${grams(r.g)} g`}
                    </Text>
                  </Row>
                  {m.targets ? <ProgressBar value={r.g} max={m.targets[`${r.key}_g` as const]} /> : null}
                  {r.pct != null ? <Text variant="caption">{tr("nutrition.share", { n: r.pct })}</Text> : null}
                </View>
              ))}
              {m.targets ? <Text variant="caption">{tr("nutrition.targetsNote")}</Text> : null}
              {m.meals_without_macros > 0 ? <Text variant="caption">{tr("nutrition.partial", { n: m.meals_without_macros, total: m.meals_total })}</Text> : null}
            </>
          ) : (
            <Text muted>{tr("nutrition.none")}</Text>
          )}
        </Card>
      ) : null}

      {m?.protein_tip ? (
        <Card>
          <Text variant="heading">{tr("nutrition.tipTitle")}</Text>
          <Text muted>{tr("nutrition.tipBody", { days: m.protein_tip.days, avg: m.protein_tip.avg_g, target: m.protein_tip.target_g })}</Text>
        </Card>
      ) : null}

      <Text variant="heading">{tr("nutrition.meals")}</Text>
      {meals.data && list.length === 0 ? <Text muted>{tr("nutrition.noMeals")}</Text> : null}
      {list.map((meal) => <MealRow key={meal.id} meal={meal} />)}
    </Screen>
  );
}

function MealRow({ meal }: { meal: MealLog }) {
  const { t: tr } = useTranslation();
  const known = meal.protein_g != null || meal.carbs_g != null || meal.fat_g != null;
  return (
    <Card>
      <Row>
        {meal.photo_path ? <AuthImage path={meal.photo_path} style={{ width: 48, height: 48, borderRadius: 8 }} /> : null}
        <View style={{ flex: 1 }}>
          <Text>{meal.name}</Text>
          <Text variant="caption">{tr(`screens.mealType.${meal.meal_type}`, { defaultValue: meal.meal_type })}{meal.calorie_source === "estimated" ? ` · ${tr("screens.meals.estimated")}` : ""}</Text>
        </View>
        <Text style={{ fontWeight: "600" }}>{meal.calorie_source === "estimated" ? "~" : ""}{meal.calories} {tr("screens.kcal")}</Text>
      </Row>
      {known ? <Text variant="caption">{tr("nutrition.perMeal", { p: grams(meal.protein_g), c: grams(meal.carbs_g), f: grams(meal.fat_g) })}</Text> : null}
    </Card>
  );
}
