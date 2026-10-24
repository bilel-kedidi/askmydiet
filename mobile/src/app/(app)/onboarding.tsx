import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { api, ApiError } from "@/api/client";
import { useCreateWeighIn, useGoalPreview, useProfile, useUpdateAccount, useUpdateProfile } from "@/api/hooks";
import type { ActivityLevel, GoalPace, GoalPreviewParams, Sex, UnitSystem } from "@/api/types";
import { errorMessage, parseNumber } from "@/lib/forms";
import { ACTIVITY_OPTIONS, formatLongDate, formatWeeks, useDebounced, validateAboutYou } from "@/lib/goal";
import { cmToFtIn, defaultUnits, formatVolume, formatWeight, ftInToCm, round1, weeklyPaceLabel, weightFromInput, weightInput, weightLabel } from "@/lib/units";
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
  const [saved, setSaved] = useState<{ calories: number; date: string | null; pace: number } | null>(null);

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
          height_cm: h, weight_kg: w,
          ...(t && !Number.isNaN(t) ? { target_weight_kg: t } : {}),
          ...(step >= 4 && sex && activity ? { sex, birth_date: birthDate, activity_level: activity } : {}),
        }
      : null,
  );
  const preview = useGoalPreview(params);
  const p = preview.data;

  // Pre-fill the suggested target the first time we have one.
  useEffect(() => {
    if (p && target === "" && p.loss_recommended) setTarget(weightInput(p.suggested_target_kg, units));
  }, [p, target, units]);

  // Pre-select the recommended pace when the paces first arrive.
  useEffect(() => {
    if (p?.paces.length && pace === null) setPace(p.paces.find((x) => x.recommended)?.weekly_loss_kg ?? p.paces[0].weekly_loss_kg);
  }, [p, pace]);

  const chosen: GoalPace | undefined = p?.paces.find((x) => x.weekly_loss_kg === pace);
  const underweight = p?.bmi_category === "underweight";
  const targetOk = !!p && !!t && !Number.isNaN(t) && !p.target_error && !underweight && !preview.isPlaceholderData;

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
    if (!chosen || !sex || !activity || !h || !w || !t) return;
    setSaveError(null);
    try {
      await update.mutateAsync({
        sex, birth_date: birthDate, height_cm: h, activity_level: activity, start_weight_kg: w, target_weight_kg: t,
        target_date: chosen.target_date, daily_calorie_target: chosen.daily_calories,
      });
      if (!edit) {
        // Seed the weight chart; a same-day duplicate is harmless.
        await createWeighIn.mutateAsync({ weight_kg: w }).catch((e: unknown) => {
          if (!(e instanceof ApiError && e.status === 422)) throw e;
        });
      }
      if (user?.unit_system !== units) await updateAccount.mutateAsync({ unit_system: units }).then(setUser);
      setSaved({ calories: chosen.daily_calories, date: chosen.target_date, pace: chosen.weekly_loss_kg });
      setStep(5);
    } catch (e) {
      setSaveError(errorMessage(e));
    }
  };

  return (
    <Screen>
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
          <Button title="Continue" onPress={next} />
        </>
      ) : null}

      {step === 2 ? (
        <>
          <StepHeader step={2} total={TOTAL} title="Your goal" subtitle="Pick a target that is realistic for you." />
          <QueryState loading={preview.isPending} error={preview.error} onRetry={preview.refetch} />
          {p ? (
            <>
              <Card>
                <Text muted>Your BMI is {p.bmi}, which is {p.bmi_category === "healthy" ? "in the healthy range" : p.bmi_category === "underweight" ? "below the healthy range" : p.bmi_category}.</Text>
                <Text variant="caption">Healthy weight for your height: {formatWeight(p.healthy_weight_range_kg[0], units)} – {formatWeight(p.healthy_weight_range_kg[1], units)}</Text>
              </Card>
              {p.warnings.map((m) => <Card key={m}><Text>{m}</Text></Card>)}
              {!underweight ? (
                <>
                  {p.target_options.length > 0 ? (
                    <View style={{ gap: spacing.sm }}>
                      <Text variant="caption">Choose a goal, or type your own below</Text>
                      {p.target_options.map((o) => (
                        <OptionCard
                          key={o.label}
                          title={`${o.label}: ${formatWeight(o.weight_kg, units)}`}
                          description={`Lose ${formatWeight(round1(p.kg_to_lose + (t ?? p.target_weight_kg) - o.weight_kg), units)}`}
                          selected={t !== undefined && Math.abs(t - o.weight_kg) < 0.05}
                          onPress={() => setTarget(weightInput(o.weight_kg, units))}
                        />
                      ))}
                    </View>
                  ) : null}
                  <TextField label={`Target weight (${weightLabel(units)})`} value={target} onChangeText={setTarget} keyboardType="decimal-pad"
                    hint={p.loss_recommended ? "Any target above a healthy weight works. You can set a new goal later in Settings." : "You're already in a healthy range. Choose a small goal if you like."}
                    error={t && p.target_error ? p.target_error : undefined} />
                  {targetOk && p.estimated_date_at_recommended_pace ? (
                    <Card>
                      <Text variant="caption">At a steady pace ({formatWeight(p.recommended_pace_kg_per_week, units)} a week)</Text>
                      <Text variant="heading">Lose {formatWeight(p.kg_to_lose, units)} by {formatLongDate(p.estimated_date_at_recommended_pace)}</Text>
                      <Text variant="caption">{p.kg_to_lose > (w ?? 0) * 0.2 ? "That's a big goal. It works better in steps: start with a smaller milestone and set the next goal when you reach it." : "You'll pick your pace in a moment, and the date will adjust."}</Text>
                    </Card>
                  ) : null}
                </>
              ) : null}
            </>
          ) : null}
          <ButtonRow>
            <Button title="Back" variant="secondary" onPress={back} />
            <Button title="Continue" onPress={next} disabled={!targetOk} />
          </ButtonRow>
        </>
      ) : null}

      {step === 3 ? (
        <>
          <StepHeader step={3} total={TOTAL} title="How active are you?" subtitle="Think about a normal week, not your best one." />
          {ACTIVITY_OPTIONS.map((o) => (
            <OptionCard key={o.value} icon={o.icon as never} title={o.title} description={o.description} selected={activity === o.value} onPress={() => { setActivity(o.value); setPace(null); }} />
          ))}
          <ButtonRow>
            <Button title="Back" variant="secondary" onPress={back} />
            <Button title="Continue" onPress={next} disabled={!activity} />
          </ButtonRow>
        </>
      ) : null}

      {step === 4 ? (
        <>
          <StepHeader step={4} total={TOTAL} title="Choose your pace" />
          <Card>
            <Text>Pace is how much weight you aim to lose each week.</Text>
            <Text muted>A slower pace needs a smaller daily calorie cut, so it is easier to stick to. Faster is possible but harder, and we never go below a safe minimum of calories.</Text>
          </Card>
          <QueryState loading={preview.isPending} error={preview.error} onRetry={preview.refetch} />
          {p?.paces.map((x) => (
            <OptionCard
              key={x.weekly_loss_kg}
              title={weeklyPaceLabel(x.weekly_loss_kg, units)}
              badge={x.recommended ? "Recommended" : undefined}
              selected={pace === x.weekly_loss_kg}
              onPress={() => setPace(x.weekly_loss_kg)}
              description={`${x.daily_calories} kcal a day${x.target_date ? ` · reach ${formatWeight(p.target_weight_kg, units)} by ${formatLongDate(x.target_date)} (${formatWeeks(x.weeks)})` : ""}`}
              warning={x.caution}
            />
          ))}
          <ErrorText>{saveError}</ErrorText>
          <ButtonRow>
            <Button title="Back" variant="secondary" onPress={back} />
            <Button title="Create my plan" onPress={save} disabled={!chosen} loading={update.isPending} />
          </ButtonRow>
        </>
      ) : null}

      {step === 5 && saved ? <PlanSummary saved={saved} targetKg={t ?? 0} units={units} email={user?.email ?? ""} confirmed={!!user?.email_confirmed} waterMl={profile?.water_target_ml} onDone={() => router.replace("/")} edit={!!edit} /> : null}
    </Screen>
  );
}

function PlanSummary({ saved, targetKg, units, email, confirmed, waterMl, onDone, edit }: {
  saved: { calories: number; date: string | null; pace: number }; targetKg: number; units: UnitSystem; email: string; confirmed: boolean; waterMl?: number; onDone: () => void; edit: boolean;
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
        <Text muted>Target {formatWeight(targetKg, units)} by {formatLongDate(saved.date)}, losing about {formatWeight(saved.pace, units)} a week.</Text>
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
      <Button title={edit ? "Done" : "Start my plan"} onPress={onDone} />
      <Text variant="caption" style={{ marginTop: spacing.xs }}>You can change any of this later in Settings.</Text>
    </>
  );
}
