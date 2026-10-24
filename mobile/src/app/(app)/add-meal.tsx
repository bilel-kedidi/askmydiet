import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Image, View } from "react-native";

import { estimateMeal } from "@/api/meals";
import { useQueryClient } from "@tanstack/react-query";

import { keys, useCreateMeal } from "@/api/hooks";
import { ApiError } from "@/api/client";
import type { MealEstimateResponse, MealType } from "@/api/types";
import { errorMessage, fieldErrors, parseNumber } from "@/lib/forms";
import { pickMealPhoto } from "@/lib/photo";
import { Button, ButtonRow, Card, ErrorText, Screen, Segmented, Text, TextField, spacing, useTheme } from "@/ui";

const TYPES: { value: MealType; label: string }[] = [
  { value: "breakfast", label: "Breakfast" }, { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" }, { value: "snack", label: "Snack" },
];
type Mode = "photo" | "describe" | "manual";

function guessType(): MealType {
  const h = new Date().getHours();
  return h < 11 ? "breakfast" : h < 15 ? "lunch" : h < 18 ? "snack" : "dinner";
}

export default function AddMeal() {
  const params = useLocalSearchParams<{ plan_item_id?: string; name?: string; calories?: string; meal_type?: string }>();
  const router = useRouter();
  const t = useTheme();
  const create = useCreateMeal();
  const qc = useQueryClient();
  const prefilled = !!params.name; // came from a plan item: just confirm

  const [mode, setMode] = useState<Mode>(prefilled ? "manual" : "photo");
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [result, setResult] = useState<MealEstimateResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [upgrade, setUpgrade] = useState(false);

  const [mealType, setMealType] = useState<MealType>(TYPES.some((x) => x.value === params.meal_type) ? (params.meal_type as MealType) : guessType());
  const [name, setName] = useState(params.name ?? "");
  const [calories, setCalories] = useState(params.calories ?? "");
  const fe = fieldErrors(create.error);

  const reset = (m: Mode) => {
    setMode(m);
    setResult(null);
    setError(null);
  };

  const pick = async (source: "camera" | "library") => {
    setError(null);
    try {
      const r = await pickMealPhoto(source);
      if (!r) return;
      if ("error" in r) return setError(r.error);
      setPhotoUri(r.uri);
      setResult(null);
    } catch {
      setError("Couldn't open the photo. Please try again.");
    }
  };

  const estimate = async () => {
    setBusy(true);
    setError(null);
    try {
      setUpgrade(false);
      const r = await estimateMeal({ photoUri: mode === "photo" ? photoUri : null, description: text });
      setResult(r);
      setName(r.estimate.name);
      setCalories(String(r.estimate.calories));
      setMealType(r.estimate.meal_type);
      void qc.invalidateQueries({ queryKey: keys.subscription });
    } catch (e) {
      setUpgrade(e instanceof ApiError && e.upgradeRequired);
      setError(e instanceof ApiError && e.code === "rate_limited" ? "You've reached today's estimate limit. You can enter the calories yourself." : errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    create.mutate(
      {
        plan_item_id: params.plan_item_id || null, meal_type: mealType, name: name.trim(), calories: parseNumber(calories),
        calorie_source: result ? "estimated" : "manual",
        estimate_details: result ? { confidence: result.estimate.confidence, notes: result.estimate.notes, items: result.estimate.items } : {},
        photo_signed_id: result?.photo_signed_id ?? null,
      },
      { onSuccess: () => router.back() },
    );

  const canEstimate = mode === "photo" ? !!photoUri : text.trim().length > 2;
  const showForm = mode === "manual" || !!result;

  return (
    <Screen>
      {!prefilled ? (
        <Segmented<Mode> value={mode} onChange={reset} options={[{ value: "photo", label: "Photo" }, { value: "describe", label: "Describe" }, { value: "manual", label: "Manual" }]} />
      ) : null}

      {mode === "photo" && !result ? (
        <>
          {photoUri ? <Image source={{ uri: photoUri }} style={{ width: "100%", height: 220, borderRadius: 14 }} accessibilityLabel="Meal photo" /> : (
            <Card><Text muted>Take or choose a photo of your meal. We'll estimate the calories, and you can adjust them before saving.</Text></Card>
          )}
          <ButtonRow>
            <Button title="Take photo" variant={photoUri ? "secondary" : "primary"} onPress={() => pick("camera")} />
            <Button title="Choose photo" variant="secondary" onPress={() => pick("library")} />
          </ButtonRow>
          {photoUri ? <TextField label="Anything to add? (optional)" value={text} onChangeText={setText} placeholder="e.g. large portion, with olive oil" autoCapitalize="sentences" /> : null}
        </>
      ) : null}

      {mode === "describe" && !result ? (
        <TextField label="What did you eat?" value={text} onChangeText={setText} placeholder="e.g. two eggs, toast with butter and a coffee with milk" multiline autoCapitalize="sentences" style={{ minHeight: 90, textAlignVertical: "top" }} />
      ) : null}

      {mode !== "manual" && !result ? (
        busy ? (
          <Card><View style={{ flexDirection: "row", gap: spacing.md, alignItems: "center" }}><ActivityIndicator /><Text muted>Estimating calories…</Text></View></Card>
        ) : (
          <Button title="Estimate calories" onPress={estimate} disabled={!canEstimate} />
        )
      ) : null}

      {result ? (
        <>
          {photoUri && mode === "photo" ? <Image source={{ uri: photoUri }} style={{ width: "100%", height: 160, borderRadius: 14 }} accessibilityLabel="Meal photo" /> : null}
          <Card>
            <Text variant="caption">Estimate · {result.estimate.confidence} confidence</Text>
            {result.estimate.items.map((i, k) => (
              <View key={k} style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
                <Text style={{ flex: 1 }}>{i.name}<Text variant="caption">{i.portion ? `  ${i.portion}` : ""}</Text></Text>
                <Text muted>{i.calories}</Text>
              </View>
            ))}
            {result.estimate.notes ? <Text variant="caption" style={{ color: t.warn }}>{result.estimate.notes}</Text> : null}
            <Text variant="caption">This is an estimate. Change the numbers below if you know better.</Text>
          </Card>
        </>
      ) : null}

      <ErrorText>{error}</ErrorText>
      {upgrade ? <Button title="See Premium for more estimates" variant="secondary" onPress={() => router.push("/paywall")} /> : null}

      {showForm ? (
        <>
          <Segmented<MealType> value={mealType} onChange={setMealType} options={TYPES} />
          <TextField label="Meal" value={name} onChangeText={setName} autoCapitalize="sentences" error={fe.name} />
          <TextField label="Calories (kcal)" value={calories} onChangeText={setCalories} keyboardType="number-pad" error={fe.calories} />
          {create.error && !Object.keys(fe).length ? <ErrorText>{errorMessage(create.error)}</ErrorText> : null}
          {fe.photo ? <ErrorText>{fe.photo}</ErrorText> : null}
          <ButtonRow>
            {result ? <Button title="Try again" variant="secondary" onPress={() => { setResult(null); setError(null); }} /> : <View />}
            <Button title="Save meal" onPress={save} loading={create.isPending} disabled={!name.trim() || parseNumber(calories) === undefined} />
          </ButtonRow>
        </>
      ) : null}
    </Screen>
  );
}
