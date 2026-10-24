import { File } from "expo-file-system";

import { api } from "./client";
import type { MealEstimateResponse } from "./types";

/** Asks the server to estimate a meal's calories from a photo (local file URI) and/or a description. Saves nothing. */
export function estimateMeal({ photoUri, description }: { photoUri?: string | null; description?: string }) {
  const form = new FormData();
  if (description?.trim()) form.append("description", description.trim());
  // expo's fetch only accepts expo-file-system File objects as multipart file parts ({ uri } objects are rejected).
  if (photoUri) form.append("photo", new File(photoUri) as unknown as Blob);
  return api.upload<MealEstimateResponse>("/meal_estimates", form);
}
