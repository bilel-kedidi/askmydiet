import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { api, ApiError } from "@/api/client";
import { useCreateWeighIn, useGoalPreview, useProfile, useUpdateAccount, useUpdateProfile } from "@/api/hooks";
import type { ActivityLevel, GoalPace, GoalPreviewParams, GoalType, Sex, UnitSystem } from "@/api/types";
import { errorMessage, parseNumber } from "@/lib/forms";
import { ACTIVITY_OPTIONS, GOAL_OPTIONS, formatLongDate, formatWeeks, goalVerb, useDebounced, validateAboutYou } from "@/lib/goal";
import { cmToFtIn, defaultUnits, formatVolume, formatWeight, ftInToCm, round1, weightFromInput, weightInput, weightLabel } from "@/lib/units";
import { useAuth } from "@/stores/auth";
import { Button, ButtonRow, Card, ErrorText, QueryState, Screen, Segmented, Text, TextField, spacing } from "@/ui";
import { DateField, OptionCard, StepHeader } from "@/ui/Wizard";

const TOTAL = 5;

// First-run setup, and "Edit goal & profile" (?edit=1), as five short steps.
export default function Onboarding() {
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const router = useRouter();
  const { data: profile } = useProfile();
  const update = useUpdateProfile();
  const createWeighIn = useCreateWeighIn();
  const user = useAuth((s) => s.user);
  const setUser = useAuth((s) => s.setUser);
  const updateAccount = useUpdateAccount();

  const [step, setStep] = useState(1);
  const [units, setUnits] = useState<UnitSystem>(user?.unit_system ?? defaultUnits());
  const [goalType, setGoalType] = useState<GoalType>(profile?.goal_type ?? "lose");
  const [sex, setSex] = useState<Sex | null>(profile?.sex ?? null);
  const [birthDate, setBirthDate] = useState(profile?.birth_date ?? "1990-01-01");
  const [height, setHeight] = useState(profile?.height_cm != null ? String(profile.height_cm) : "");
  const [feet, setFeet] = useState(profile?.height_cm != null ? String(cmToFtIn(profile.height_cm).ft) : "");
  const [inches, setInches] = useState(profile?.height_cm != null ? String(cmToFtIn(profile.height_cm).inches) : "");
  const [weight, setWeight] = useState(weightInput(profile?.start_weight_kg, units));
  const [target, setTarget] = useState(weightInput(profile?.target_weight_kg, units));
  const [activity, setActivity] = useState<ActivityLevel | null>(profile?.activity_level ?? null);
  const [pace, setPace] = useState<number | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ calories: number; date: string | null; pace: number; goal: GoalType } | null>(null);

  const heightCm = units === "metric" ? parseNumber(height) : feet === "" && inches === "" ? undefined : ftInToCm(Number(feet) || 0, Number(inches) || 0);
  const h = heightCm;
  const w = weightFromInput(weight, units);
  const t = weightFromInput(target, units);
  const about = validateAboutYou({ sex, birthDate, heightCm: h, weightKg: w });
  const aboutOk = Object.keys(about).length === 0;

  // Switching units converts what is already typed instead of discarding it.
  const switchUnits = (next: UnitSystem) => {
    if (next === units) return;
    const kg = weightFromInput(weight, units);
    const tkg = weightFromInput(target, units);
    setWeight(weightInput(Number.isNaN(kg ?? NaN) ? undefined : kg, next));
    setTarget(weightInput(Number.isNaN(tkg ?? NaN) ? undefined : tkg, next));
    if (h !== undefined && !Number.isNaN(h)) {
      setHeight(String(h));
      const f = cmToFtIn(h);
      setFeet(String(f.ft));
      setInches(String(f.inches));
    }
    setUnits(next);
    setPace(null);
  };

  // One preview query serves steps 2 and 4; inputs are debounced while typing.
  const params = useDebounced<GoalPreviewParams | null>(
    step >= 2 && aboutOk && h && w
      ? {
          goal_type: goalType, height_cm: h, weight_kg: w,
          ...(goalType !== "maintain" && t && !Number.isNaN(t) ? { target_weight_kg: t } : {}),
          ...(step >= 4 && sex && activity ? { sex, birth_date: birthDate, activity_level: activity } : {}),
        }
      : null,
  );
  const preview = useGoalPreview(params);
  const p = preview.data;

  // Pre-fill the suggested target the first time we have one.
  useEffect(() => {
    if (p && goalType !== "maintain" && target === "" && p.goal_recommended && p.suggested_target_kg !== w) setTarget(weightInput(p.suggested_target_kg, units));
  }, [p, target, units, goalType, w]);

  // Pre-select the recommended pace when the paces first arrive.
  useEffect(() => {
    if (p?.paces.length && pace === null) setPace(p.paces.find((x) => x.recommended)?.weekly_kg ?? p.paces[0].weekly_kg);
  }, [p, pace]);

  const chosen: GoalPace | undefined = p?.paces.find((x) => x.weekly_kg === pace);
  // Losing isn't offered below a healthy BMI; gaining isn't offered above it (the server explains why in `warnings`).
  const blocked = (goalType === "lose" && p?.bmi_category === "underweight") || (goalType === "gain" && p ? !p.goal_recommended : false);
  const ready = !!p && !preview.isPlaceholderData;
  const targetOk = goalType === "maintain" ? ready : ready && !!t && !Number.isNaN(t) && !p.target_error && !blocked;

  const chooseGoal = (g: GoalType) => {
    if (g === goalType) return;
    setGoalType(g);
    setTarget("");
    setPace(null);
  };

  const next = () => {
    if (step === 1) {
      setShowErrors(true);
      if (!aboutOk) return;
    }
    setShowErrors(false);
    setStep((s) => s + 1);
  };
  const back = () => (step === 1 ? router.back() : setStep((s) => s - 1));

  const save = async () => {
    if (!chosen || !sex || !activity || !h || !w || (goalType !== "maintain" && !t)) return;
    setSaveError(null);
    try {
      await update.mutateAsync({
        goal_type: goalType, sex, birth_date: birthDate, height_cm: h, activity_level: activity, start_weight_kg: w,
        target_weight_kg: goalType === "maintain" ? w : t, target_date: goalType === "maintain" ? null : chosen.target_date,
        daily_calorie_target: chosen.daily_calories,
      });
      if (!edit) {
        // Seed the weight chart; a same-day duplicate is harmless.
        await createWeighIn.mutateAsync({ weight_kg: w }).catch((e: unknown) => {
          if (!(e instanceof ApiError && e.status === 422)) throw e;
        });
      }
      if (user?.unit_system !== units) await updateAccount.mutateAsync({ unit_system: units }).then(setUser);
      setSaved({ calories: chosen.daily_calories, date: chosen.target_date, pace: chosen.weekly_kg, goal: goalType });
      setStep(5);
    } catch (e) {
      setSaveError(errorMessage(e));
    }
  };

  const footer =
    step === 1 ? (
      <Button title="Continue" onPress={next} />
    ) : step === 2 ? (
      <ButtonRow>
        <Button title="Back" variant="secondary" onPress={back} />
        <Button title="Continue" onPress={next} disabled={!targetOk} />
      </ButtonRow>
    ) : step === 3 ? (
      <ButtonRow>
        <Button title="Back" variant="secondary" onPress={back} />
        <Button title="Continue" onPress={next} disabled={!activity} />
      </ButtonRow>
    ) : step === 4 ? (
      <ButtonRow>
        <Button title="Back" variant="secondary" onPress={back} />
        <Button title="Create my plan" onPress={save} disabled={!chosen} loading={update.isPending} />
      </ButtonRow>
    ) : (
      <Button title={edit ? "Done" : "Start my plan"} onPress={() => router.replace("/")} />
    );

  return (
    <Screen footer={footer}>
      {step === 1 ? (
        <>
          <StepHeader step={1} total={TOTAL} title="About you" subtitle="We use this to work out a safe daily calorie target." />
          <Segmented<UnitSystem> label="Units" value={units} onChange={switchUnits} options={[{ value: "metric", label: "Metric (cm, kg)" }, { value: "imperial", label: "US (ft, lb)" }]} />
          <Segmented<Sex> label="Sex (used for the calorie estimate)" value={sex} onChange={setSex} options={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }]} />
          {showErrors && about.sex ? <ErrorText>{about.sex}</ErrorText> : null}
          <DateField label="Birth date" value={birthDate} onChange={setBirthDate} error={showErrors ? about.birthDate : undefined} />
          {units === "metric" ? (
            <TextField label="Height (cm)" value={height} onChangeText={setHeight} keyboardType="decimal-pad" error={showErrors ? about.height : undefined} />
          ) : (
            <View style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: "row", gap: spacing.md }}>
                <View style={{ flex: 1 }}><TextField label="Height (ft)" value={feet} onChangeText={setFeet} keyboardType="number-pad" /></View>
                <View style={{ flex: 1 }}><TextField label="(in)" value={inches} onChangeText={setInches} keyboardType="number-pad" /></View>
              </View>
              {showErrors && about.height ? <ErrorText>{about.height}</ErrorText> : null}
            </View>
          )}
          <TextField label={`Current weight (${weightLabel(units)})`} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" error={showErrors ? about.weight : undefined} />
        </>
      ) : null}

      {step === 2 ? (
        <>
          <StepHeader step={2} total={TOTAL} title="Your goal" subtitle="What do you want to do?" />
          {GOAL_OPTIONS.map((o) => (
            <OptionCard key={o.value} icon={o.icon as never} title={o.title} description={o.description} selected={goalType === o.value} onPress={() => chooseGoal(o.value)} />
          ))}
          <QueryState loading={preview.isPending} error={preview.error} onRetry={preview.refetch} />
          {p ? (
            <>
              <Card>
                <Text muted>Your BMI is {p.bmi}, which is {p.bmi_category === "healthy" ? "in the healthy range" : p.bmi_category === "underweight" ? "below the healthy range" : p.bmi_category}.</Text>
                <Text variant="caption">Healthy weight for your height: {formatWeight(p.healthy_weight_range_kg[0], units)} – {formatWeight(p.healthy_weight_range_kg[1], units)}</Text>
              </Card>
              {p.warnings.map((m) => <Card key={m}><Text>{m}</Text></Card>)}
              {goalType === "maintain" ? (
                <Card>
                  <Text variant="heading">Keep your weight at {formatWeight(w, units)}</Text>
                  <Text muted>We'll set your daily calories to match what you burn. You can change your goal at any time in Settings.</Text>
                </Card>
              ) : !blocked ? (
                <>
                  {p.target_options.length > 0 ? (
                    <View style={{ gap: spacing.sm }}>
                      <Text variant="caption">Choose a goal, or type your own below</Text>
                      {p.target_options.map((o) => (
                        <OptionCard
                          key={o.label}
                          title={`${o.label}: ${formatWeight(o.weight_kg, units)}`}
                          description={`${goalVerb(goalType)} ${formatWeight(round1(Math.abs((w ?? 0) - o.weight_kg)), units)}`}
                          selected={t !== undefined && Math.abs(t - o.weight_kg) < 0.05}
                          onPress={() => setTarget(weightInput(o.weight_kg, units))}
                        />
                      ))}
                    </View>
                  ) : null}
                  <TextField label={`Target weight (${weightLabel(units)})`} value={target} onChangeText={setTarget} keyboardType="decimal-pad"
                    hint={p.goal_recommended ? "Any safe target works. You can set a new goal later in Settings." : "You're already in a healthy range. Choose a small goal if you like."}
                    error={t && p.target_error ? p.target_error : undefined} />
                  {targetOk && p.estimated_date_at_recommended_pace ? (
                    <Card>
                      <Text variant="caption">At a steady pace ({formatWeight(p.recommended_pace_kg_per_week, units)} a week)</Text>
                      <Text variant="heading">{goalVerb(goalType)} {formatWeight(p.kg_to_change, units)} by {formatLongDate(p.estimated_date_at_recommended_pace)}</Text>
                      <Text variant="caption">{goalType === "lose" && p.kg_to_change > (w ?? 0) * 0.2 ? "That's a big goal. It works better in steps: start with a smaller milestone and set the next goal when you reach it." : "You'll pick your pace in a moment, and the date will adjust."}</Text>
                    </Card>
                  ) : null}
                </>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}

      {step === 3 ? (
        <>
          <StepHeader step={3} total={TOTAL} title="How active are you?" subtitle="Think about a normal week, not your best one." />
          {ACTIVITY_OPTIONS.map((o) => (
            <OptionCard key={o.value} icon={o.icon as never} title={o.title} description={o.description} selected={activity === o.value} onPress={() => { setActivity(o.value); setPace(null); }} />
          ))}
        </>
      ) : null}

      {step === 4 ? (
        <>
          <StepHeader step={4} total={TOTAL} title={goalType === "maintain" ? "Your daily calories" : "Choose your pace"} />
          <Card>
            {goalType === "maintain" ? (
              <>
                <Text>To keep your weight steady, you eat about what you burn.</Text>
                <Text muted>This is an estimate from your age, size and activity. If your weight drifts, we'll help you adjust it.</Text>
              </>
            ) : goalType === "gain" ? (
              <>
                <Text>Pace is how much weight you aim to gain each week.</Text>
                <Text muted>Slow and steady works best: a small daily surplus, enough protein, and strength training so more of it is muscle. We cap it at 0.5 kg (about 1 lb) a week.</Text>
              </>
            ) : (
              <>
                <Text>Pace is how much weight you aim to lose each week.</Text>
                <Text muted>A slower pace needs a smaller daily calorie cut, so it is easier to stick to. Faster is possible but harder, and we never go below a safe minimum of calories.</Text>
              </>
            )}
          </Card>
          <QueryState loading={preview.isPending} error={preview.error} onRetry={preview.refetch} />
          {p?.paces.map((x) => (
            <OptionCard
              key={x.weekly_kg}
              title={goalType === "maintain" ? "Maintain your weight" : `${goalVerb(goalType)} ${formatWeight(x.weekly_kg, units)} per week`}
              badge={x.recommended ? "Recommended" : undefined}
              selected={pace === x.weekly_kg}
              onPress={() => setPace(x.weekly_kg)}
              description={goalType === "maintain" ? `${x.daily_calories} kcal a day · keeps your weight steady` : `${x.daily_calories} kcal a day${x.target_date ? ` · reach ${formatWeight(p.target_weight_kg, units)} by ${formatLongDate(x.target_date)} (${formatWeeks(x.weeks)})` : ""}`}
              warning={x.caution}
            />
          ))}
          <ErrorText>{saveError}</ErrorText>
        </>
      ) : null}

      {step === 5 && saved ? <PlanSummary saved={saved} targetKg={goalType === "maintain" ? (w ?? 0) : (t ?? 0)} units={units} email={user?.email ?? ""} confirmed={!!user?.email_confirmed} waterMl={profile?.water_target_ml} edit={!!edit} /> : null}
    </Screen>
  );
}

function PlanSummary({ saved, targetKg, units, email, confirmed, waterMl, edit }: {
  saved: { calories: number; date: string | null; pace: number; goal: GoalType }; targetKg: number; units: UnitSystem; email: string; confirmed: boolean; waterMl?: number; edit: boolean;
}) {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const resend = async () => {
    setError(null);
    try {
      await api.post("/auth/email_confirmation");
      setSent(true);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <>
      <StepHeader step={5} total={TOTAL} title="Your plan is ready" subtitle="Here is what we set up for you." />
      <Card>
        <Text variant="caption">Daily calories</Text>
        <Text style={{ fontSize: 36, fontWeight: "700" }}>{saved.calories}<Text muted> kcal</Text></Text>
        <Text muted>
          {saved.goal === "maintain"
            ? `Keep your weight around ${formatWeight(targetKg, units)}.`
            : `Target ${formatWeight(targetKg, units)} by ${formatLongDate(saved.date)}, ${saved.goal === "gain" ? "gaining" : "losing"} about ${formatWeight(saved.pace, units)} a week.`}
        </Text>
      </Card>
      {waterMl ? (
        <Card>
          <Text variant="caption">Daily water</Text>
          <Text variant="heading">{formatVolume(waterMl, units)}</Text>
        </Card>
      ) : null}
      {!confirmed ? (
        <Card>
          <Text variant="heading">Confirm your email</Text>
          <Text muted>We sent a link to {email}. Confirming lets you recover your account if you forget your password. You can keep going and do it later.</Text>
          {sent ? <Text variant="caption">Sent again. Check your inbox.</Text> : <Button title="Resend email" variant="secondary" onPress={resend} />}
          <ErrorText>{error}</ErrorText>
        </Card>
      ) : null}
      <Text variant="caption" style={{ marginTop: spacing.xs }}>You can change any of this later in Settings.</Text>
    </>
  );
}
