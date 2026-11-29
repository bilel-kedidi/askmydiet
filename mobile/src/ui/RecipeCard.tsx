import { useRouter } from "expo-router";
import { View } from "react-native";
import { useTranslation } from "react-i18next";

import type { Recipe } from "@/api/types";
import { Button, Card, Row, Text, useTheme } from "@/ui";
import { recipePhotoPath } from "@/lib/recipePhoto";
import { AuthImage } from "@/ui/AuthImage";

const PREVIEW = 3;

export function recipeMeta(recipe: Recipe, tr: (key: string, opts?: Record<string, unknown>) => string): string {
  return [
    tr("recipes.serves", { n: recipe.servings }),
    recipe.calories_per_serving != null && tr("recipes.kcal", { n: recipe.calories_per_serving }),
    recipe.protein_g_per_serving != null && tr("recipes.protein", { n: recipe.protein_g_per_serving }),
  ].filter(Boolean).join(" · ");
}

/** The dish's emoji in a soft tinted square (a plate when the coach sent none). */
export function RecipeEmoji({ emoji, size = 56 }: { emoji: string | null; size?: number }) {
  const t = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, alignItems: "center", justifyContent: "center", backgroundColor: t.tint }}>
      <Text style={{ fontSize: size * 0.55 }}>{emoji ?? "🍽️"}</Text>
    </View>
  );
}

/** The user's own photo of the dish when there is one, otherwise the emoji tile. */
export function RecipeThumb({ recipe, size = 56 }: { recipe: Recipe; size?: number }) {
  return recipe.photo_path
    ? <AuthImage path={recipePhotoPath(recipe, { thumb: true })} style={{ width: size, height: size, borderRadius: size * 0.3 }} />
    : <RecipeEmoji emoji={recipe.emoji} size={size} />;
}

/** A recipe the coach wrote: title, key numbers and the first ingredients, opening the full recipe. */
export function RecipeCard({ recipe }: { recipe: Recipe }) {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const open = () => router.push({ pathname: "/recipe", params: { id: recipe.id } });
  const extra = recipe.ingredients.length - PREVIEW;

  return (
    <Card>
      <Row style={{ justifyContent: "flex-start" }}>
        <RecipeThumb recipe={recipe} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading">{recipe.title}</Text>
          <Text variant="caption">{recipeMeta(recipe, tr)}</Text>
        </View>
      </Row>
      {recipe.ingredients.slice(0, PREVIEW).map((line, i) => <Text key={i} variant="caption">• {line}</Text>)}
      {extra > 0 ? <Text variant="caption">{tr("recipes.more", { n: extra })}</Text> : null}
      <Button title={tr("recipes.cook")} onPress={open} />
    </Card>
  );
}
