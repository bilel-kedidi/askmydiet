import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";

import { ApiError } from "@/api/client";
import { useCalorieSuggestion, useCreateWeighIn, useProfile, useUpdateProfile } from "@/api/hooks";
import type { ActivityLevel, Profile, Sex } from "@/api/types";
import { errorMessage, fieldErrors, numStr, parseNumber } from "@/lib/forms";
import { Button, Card, ErrorText, Screen, Segmented, Text, TextField } from "@/ui";

const ACTIVITY: { value: ActivityLevel; label: string }[] = [
  { value: "sedentary", label: "Sedentary" }, { value: "light", label: "Light" }, { value: "moderate", label: "Moderate" },
  { value: "active", label: "Active" }, { value: "very_active", label: "Very active" },
];
const PACE = [
  { value: "0.25", label: "0.25 kg/wk" }, { value: "0.5", label: "0.5 kg/wk" },
  { value: "0.75", label: "0.75 kg/wk" }, { value: "1", label: "1 kg/wk" },
];

// First-run setup and "edit goal" (?edit=1) share this screen.
export default function Onboarding() {
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const router = useRouter();
  const { data: profile } = useProfile();
  const update = useUpdateProfile();
  const suggest = useCalorieSuggestion();
  const createWeighIn = useCreateWeighIn();

  const [sex, setSex] = useState<Sex | null>(profile?.sex ?? null);
  const [birthDate, setBirthDate] = useState(profile?.birth_date ?? "");
  const [height, setHeight] = useState(numStr(profile?.height_cm));
  const [activity, setActivity] = useState<ActivityLevel | null>(profile?.activity_level ?? null);
  const [weight, setWeight] = useState(numStr(profile?.start_weight_kg));
  const [target, setTarget] = useState(numStr(profile?.target_weight_kg));
  const [targetDate, setTargetDate] = useState(profile?.target_date ?? "");
  const [pace, setPace] = useState("0.5");
  const [calories, setCalories] = useState(numStr(profile?.daily_calorie_target));
  const [floorNote, setFloorNote] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const fe = fieldErrors(error);

  const body = (): Partial<Profile> => ({
    sex, birth_date: birthDate || null, height_cm: parseNumber(height) ?? null, activity_level: activity,
    start_weight_kg: parseNumber(weight) ?? null, target_weight_kg: parseNumber(target) ?? null, target_date: targetDate || null,
  });

  const ready = !!sex && /^\d{4}-\d{2}-\d{2}$/.test(birthDate) && !!parseNumber(height) && !!activity && !!parseNumber(weight) && !!parseNumber(target);

  const calculate = async () => {
    setError(null);
    try {
      await update.mutateAsync(body());
      const s = await suggest.mutateAsync(Number(pace));
      setCalories(String(s.suggested));
      setFloorNote(s.floor_applied ? `Raised to the minimum of ${s.calorie_floor} kcal/day — going lower isn't safe without medical supervision.` : null);
    } catch (e) {
      setError(e);
    }
  };

  const save = async () => {
    setError(null);
    try {
      await update.mutateAsync({ ...body(), daily_calorie_target: parseNumber(calories) ?? null });
      if (!edit) {
        // Seed the weight chart; a same-day duplicate is harmless.
        await createWeighIn.mutateAsync({ weight_kg: parseNumber(weight) }).catch((e: unknown) => {
          if (!(e instanceof ApiError && e.status === 422)) throw e;
        });
      }
      router.replace("/");
    } catch (e) {
      setError(e);
    }
  };

  return (
    <Screen>
      {!edit ? <Text muted>Tell us about you so we can set a safe daily calorie target.</Text> : null}
      <Segmented<Sex> label="Sex (used for the calorie estimate)" value={sex} onChange={setSex} options={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }]} />
      <TextField label="Birth date" value={birthDate} onChangeText={setBirthDate} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" error={fe.birth_date} />
      <TextField label="Height (cm)" value={height} onChangeText={setHeight} keyboardType="decimal-pad" error={fe.height_cm} />
      <Segmented<ActivityLevel> label="Activity level" value={activity} onChange={setActivity} options={ACTIVITY} />
      <TextField label="Current weight (kg)" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" error={fe.start_weight_kg} />
      <TextField label="Target weight (kg)" value={target} onChangeText={setTarget} keyboardType="decimal-pad" error={fe.target_weight_kg} />
      <TextField label="Target date (optional)" value={targetDate} onChangeText={setTargetDate} placeholder="YYYY-MM-DD" error={fe.target_date} hint="We'll flag it if it's too fast to be safe." />
      <Segmented label="Pace" value={pace} onChange={setPace} options={PACE} />
      <Button title="Calculate my daily calories" variant="secondary" onPress={calculate} disabled={!ready} loading={suggest.isPending} />

      <Card>
        <TextField label="Daily calorie target (kcal)" value={calories} onChangeText={setCalories} keyboardType="number-pad" error={fe.daily_calorie_target} />
        {floorNote ? <Text variant="caption">{floorNote}</Text> : null}
      </Card>

      {error && !Object.keys(fe).length ? <ErrorText>{errorMessage(error)}</ErrorText> : null}
      <Button title={edit ? "Save" : "Start my plan"} onPress={save} disabled={!ready || !parseNumber(calories)} loading={update.isPending} />
    </Screen>
  );
}
