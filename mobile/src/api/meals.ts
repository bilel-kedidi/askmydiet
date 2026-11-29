import { File } from "expo-file-system";

import { backgroundResult, type PendingAiRequest } from "./aiRequests";
import { api } from "./client";
import type { MealEstimateResponse, MealType, ProgressPhoto, Recipe } from "./types";

/** Asks the server to estimate a meal's calories from a photo (local file URI) and/or a description. Saves nothing. */
export async function estimateMeal({ photoUri, description, signal }: { photoUri?: string | null; description?: string; signal?: AbortSignal }) {
  const form = new FormData();
  form.append("background", "1");
  if (description?.trim()) form.append("description", description.trim());
  // expo's fetch only accepts expo-file-system File objects as multipart file parts ({ uri } objects are rejected).
  if (photoUri) form.append("photo", new File(photoUri) as unknown as Blob);
  return backgroundResult<MealEstimateResponse>(await api.upload<MealEstimateResponse | PendingAiRequest>("/meal_estimates", form), { signal });
}

type RecipeBatch = { data: Recipe[]; dropped: number };

/** Has the server write a batch of catalog recipes (all meal types, or one) and waits for them. */
export async function generateRecipes(mealType?: MealType) {
  const body = { background: true, ...(mealType ? { meal_type: mealType } : {}) };
  return backgroundResult<RecipeBatch>(await api.post<RecipeBatch | PendingAiRequest>("/recipe_catalog", body));
}

/** Uploads a body-progress photo (local file URI). */
export function uploadProgressPhoto({ photoUri, takenOn, note }: { photoUri: string; takenOn?: string; note?: string }) {
  const form = new FormData();
  if (takenOn) form.append("taken_on", takenOn);
  if (note?.trim()) form.append("note", note.trim());
  form.append("photo", new File(photoUri) as unknown as Blob);
  return api.upload<ProgressPhoto>("/progress_photos", form);
}

/** Uploads the user's own photo of a recipe (local file URI). Replaces any earlier one. */
export function uploadRecipePhoto({ id, photoUri }: { id: string; photoUri: string }) {
  const form = new FormData();
  form.append("photo", new File(photoUri) as unknown as Blob);
  return api.upload<Recipe>(`/recipes/${id}/photo`, form);
}
