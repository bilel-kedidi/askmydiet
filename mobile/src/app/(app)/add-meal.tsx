import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";

import { useCreateMeal } from "@/api/hooks";
import type { MealType } from "@/api/types";
import { errorMessage, fieldErrors, parseNumber } from "@/lib/forms";
import { Button, ErrorText, Screen, Segmented, TextField } from "@/ui";

const TYPES: { value: MealType; label: string }[] = [
  { value: "breakfast", label: "Breakfast" }, { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" }, { value: "snack", label: "Snack" },
];

function guessType(): MealType {
  const h = new Date().getHours();
  return h < 11 ? "breakfast" : h < 15 ? "lunch" : h < 18 ? "snack" : "dinner";
}

export default function AddMeal() {
  const params = useLocalSearchParams<{ plan_item_id?: string; name?: string; calories?: string; meal_type?: string }>();
  const router = useRouter();
  const create = useCreateMeal();
  const initialType = TYPES.some((t) => t.value === params.meal_type) ? (params.meal_type as MealType) : guessType();

  const [mealType, setMealType] = useState<MealType>(initialType);
  const [name, setName] = useState(params.name ?? "");
  const [calories, setCalories] = useState(params.calories ?? "");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const fe = fieldErrors(create.error);

  const submit = () =>
    create.mutate(
      {
        plan_item_id: params.plan_item_id || null, meal_type: mealType, name: name.trim(), calories: parseNumber(calories),
        protein_g: parseNumber(protein) ?? null, carbs_g: parseNumber(carbs) ?? null, fat_g: parseNumber(fat) ?? null,
      },
      { onSuccess: () => router.back() },
    );

  return (
    <Screen>
      <Segmented<MealType> value={mealType} onChange={setMealType} options={TYPES} />
      <TextField label="What did you eat?" value={name} onChangeText={setName} autoCapitalize="sentences" error={fe.name} />
      <TextField label="Calories (kcal)" value={calories} onChangeText={setCalories} keyboardType="number-pad" error={fe.calories} />
      <TextField label="Protein (g, optional)" value={protein} onChangeText={setProtein} keyboardType="decimal-pad" />
      <TextField label="Carbs (g, optional)" value={carbs} onChangeText={setCarbs} keyboardType="decimal-pad" />
      <TextField label="Fat (g, optional)" value={fat} onChangeText={setFat} keyboardType="decimal-pad" />
      {create.error && !Object.keys(fe).length ? <ErrorText>{errorMessage(create.error)}</ErrorText> : null}
      <Button title="Save meal" onPress={submit} loading={create.isPending} disabled={!name.trim() || parseNumber(calories) === undefined} />
    </Screen>
  );
}
