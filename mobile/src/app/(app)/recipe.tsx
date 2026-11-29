import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, View } from "react-native";

import { recipePhotoPath } from "@/lib/recipePhoto";
import { useDeleteRecipe, useDeleteRecipePhoto, useRecipeCatalogEnabled, useRecipes, useUploadRecipePhoto } from "@/api/hooks";
import { pickMealPhoto } from "@/lib/photo";
import { AuthImage } from "@/ui/AuthImage";
import { Button, QueryState, Row, Screen, Text, spacing, useTheme } from "@/ui";
import { RecipeEmoji, recipeMeta } from "@/ui/RecipeCard";

export default function RecipeDetail() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const recipes = useRecipes();
  const del = useDeleteRecipe();
  const photosEnabled = useRecipeCatalogEnabled();
  const upload = useUploadRecipePhoto();
  const removePhoto = useDeleteRecipePhoto();
  const [photoError, setPhotoError] = useState<string | null>(null);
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

  const choosePhoto = (source: "camera" | "library") => {
    setPhotoError(null);
    void pickMealPhoto(source).then((picked) => {
      if (!picked) return;
      if ("error" in picked) return setPhotoError(picked.error);
      upload.mutate({ id: recipe.id, photoUri: picked.uri }, { onError: () => setPhotoError(tr("recipes.photoFailed")) });
    });
  };
  const photoMenu = () =>
    Alert.alert(recipe.photo_path ? tr("recipes.changePhoto") : tr("recipes.addPhoto"), undefined, [
      { text: tr("forms.addMeal.takePhoto"), onPress: () => choosePhoto("camera") },
      { text: tr("forms.addMeal.choosePhoto"), onPress: () => choosePhoto("library") },
      { text: tr("screens.cancel"), style: "cancel" },
    ]);

  return (
    <Screen>
      <Stack.Screen options={{ title: recipe.title }} />
      {recipe.photo_path ? <AuthImage path={recipePhotoPath(recipe)} style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 20 }} /> : null}
      <Row style={{ justifyContent: "flex-start" }}>
        {recipe.photo_path ? null : <RecipeEmoji emoji={recipe.emoji} size={72} />}
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text variant="title">{recipe.title}</Text>
          <Text muted>{recipeMeta(recipe, tr)}</Text>
        </View>
      </Row>

      {photosEnabled ? (
        <View style={{ gap: spacing.sm }}>
          <Button title={recipe.photo_path ? tr("recipes.changePhoto") : tr("recipes.addPhoto")} variant="secondary" onPress={photoMenu} loading={upload.isPending} />
          {recipe.photo_path ? <Button title={tr("recipes.removePhoto")} variant="secondary" onPress={() => removePhoto.mutate(recipe.id)} loading={removePhoto.isPending} /> : null}
          {photoError ? <Text variant="caption" style={{ color: t.danger }}>{photoError}</Text> : null}
        </View>
      ) : null}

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
