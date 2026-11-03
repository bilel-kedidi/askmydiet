import { useTranslation } from "react-i18next";

import { useRecipes } from "@/api/hooks";
import { QueryState, Screen, Text } from "@/ui";
import { RecipeCard } from "@/ui/RecipeCard";

export default function Recipes() {
  const { t: tr } = useTranslation();
  const recipes = useRecipes();

  return (
    <Screen>
      <Text muted>{tr("recipes.intro")}</Text>
      <QueryState loading={recipes.isPending} error={recipes.error} onRetry={recipes.refetch} />
      {recipes.data && recipes.data.data.length === 0 ? <Text muted>{tr("recipes.empty")}</Text> : null}
      {recipes.data?.data.map((r) => <RecipeCard key={r.id} recipe={r} />)}
    </Screen>
  );
}
