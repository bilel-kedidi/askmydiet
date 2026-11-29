import type { Recipe } from "@/api/types";

/** The recipe photo's URL. Naming the photo's version lets it be cached for long and still change when replaced. */
export function recipePhotoPath(recipe: Pick<Recipe, "photo_path" | "photo_version">, { thumb = false } = {}): string {
  const query = [thumb ? "size=thumb" : null, recipe.photo_version ? `v=${recipe.photo_version}` : null].filter(Boolean).join("&");
  return query ? `${recipe.photo_path}?${query}` : `${recipe.photo_path}`;
}
