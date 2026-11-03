import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import type { Recipe } from "@/api/types";
import { Button, Card, Text } from "@/ui";

const PREVIEW = 3;

export function recipeMeta(recipe: Recipe, tr: (key: string, opts?: Record<string, unknown>) => string): string {
  return [
    tr("recipes.serves", { n: recipe.servings }),
    recipe.calories_per_serving != null && tr("recipes.kcal", { n: recipe.calories_per_serving }),
    recipe.protein_g_per_serving != null && tr("recipes.protein", { n: recipe.protein_g_per_serving }),
  ].filter(Boolean).join(" · ");
}

/** A recipe the coach wrote: title, key numbers and the first ingredients, opening the full recipe. */
export function RecipeCard({ recipe }: { recipe: Recipe }) {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const open = () => router.push({ pathname: "/recipe", params: { id: recipe.id } });
  const extra = recipe.ingredients.length - PREVIEW;

  return (
    <Card>
      <Text variant="heading">{recipe.title}</Text>
      <Text variant="caption">{recipeMeta(recipe, tr)}</Text>
      {recipe.ingredients.slice(0, PREVIEW).map((line, i) => <Text key={i} variant="caption">• {line}</Text>)}
      {extra > 0 ? <Text variant="caption">{tr("recipes.more", { n: extra })}</Text> : null}
      <Button title={tr("recipes.cook")} onPress={open} />
    </Card>
  );
}
