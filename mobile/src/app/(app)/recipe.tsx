import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, View } from "react-native";

import { useDeleteRecipe, useRecipes } from "@/api/hooks";
import { Button, QueryState, Row, Screen, Text, spacing, useTheme } from "@/ui";
import { RecipeEmoji, recipeMeta } from "@/ui/RecipeCard";

export default function RecipeDetail() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const recipes = useRecipes();
  const del = useDeleteRecipe();
  const [done, setDone] = useState<Set<number>>(new Set());
  const recipe = recipes.data?.data.find((r) => r.id === id);

  if (!recipe) {
    return (
      <Screen>
        <QueryState loading={recipes.isPending} error={recipes.error} onRetry={recipes.refetch} />
        {recipes.data ? <Text muted>{tr("recipes.notFound")}</Text> : null}
      </Screen>
    );
  }

  const toggle = (i: number) =>
    setDone((prev) => {
      const next = new Set(prev);
      if (!next.delete(i)) next.add(i);
      return next;
    });

  const confirmDelete = () =>
    Alert.alert(tr("recipes.deleteTitle"), tr("recipes.deleteBody"), [
      { text: tr("screens.cancel"), style: "cancel" },
      { text: tr("screens.delete"), style: "destructive", onPress: () => del.mutate(recipe.id, { onSuccess: () => router.back() }) },
    ]);

  return (
    <Screen>
      <Stack.Screen options={{ title: recipe.title }} />
      <Row style={{ justifyContent: "flex-start" }}>
        <RecipeEmoji emoji={recipe.emoji} size={72} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text variant="title">{recipe.title}</Text>
          <Text muted>{recipeMeta(recipe, tr)}</Text>
        </View>
      </Row>

      <Text variant="heading">{tr("recipes.ingredients")}</Text>
      {recipe.ingredients.map((line, i) => <Text key={i}>• {line}</Text>)}

      <Text variant="heading">{tr("recipes.steps")}</Text>
      {recipe.steps.map((line, i) => (
        <Pressable key={i} onPress={() => toggle(i)} accessibilityRole="checkbox" accessibilityState={{ checked: done.has(i) }}>
          <Row style={{ alignItems: "flex-start" }}>
            <Text style={{ color: done.has(i) ? t.primary : t.muted, fontWeight: "700" }}>{done.has(i) ? "✓" : `${i + 1}.`}</Text>
            <Text style={{ flex: 1, opacity: done.has(i) ? 0.5 : 1, textDecorationLine: done.has(i) ? "line-through" : "none" }}>{line}</Text>
          </Row>
        </Pressable>
      ))}

      <Button title={tr("recipes.delete")} variant="secondary" onPress={confirmDelete} loading={del.isPending} />
    </Screen>
  );
}
