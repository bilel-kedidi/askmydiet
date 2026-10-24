import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";

import { api, ApiError } from "@/api/client";
import { useCreateWeighIn, useGoalPreview, useProfile, useUpdateProfile } from "@/api/hooks";
import type { ActivityLevel, GoalPace, GoalPreviewParams, Sex } from "@/api/types";
import { errorMessage, numStr, parseNumber } from "@/lib/forms";
import { ACTIVITY_OPTIONS, formatLongDate, formatWeeks, paceLabel, useDebounced, validateAboutYou } from "@/lib/goal";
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

  const [step, setStep] = useState(1);
  const [sex, setSex] = useState<Sex | null>(profile?.sex ?? null);
  const [birthDate, setBirthDate] = useState(profile?.birth_date ?? "1990-01-01");
  const [height, setHeight] = useState(numStr(profile?.height_cm));
  const [weight, setWeight] = useState(numStr(profile?.start_weight_kg));
  const [target, setTarget] = useState(numStr(profile?.target_weight_kg));
  const [activity, setActivity] = useState<ActivityLevel | null>(profile?.activity_level ?? null);
  const [pace, setPace] = useState<number | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ calories: number; date: string | null; pace: number } | null>(null);

  const about = validateAboutYou({ sex, birthDate, height, weight });
  const h = parseNumber(height);
  const w = parseNumber(weight);
  const t = parseNumber(target);
  const aboutOk = Object.keys(about).length === 0;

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
    if (p && target === "" && p.loss_recommended) setTarget(String(p.suggested_target_kg));
  }, [p, target]);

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
          <Segmented<Sex> label="Sex (used for the calorie estimate)" value={sex} onChange={setSex} options={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }]} />
          {showErrors && about.sex ? <ErrorText>{about.sex}</ErrorText> : null}
          <DateField label="Birth date" value={birthDate} onChange={setBirthDate} error={showErrors ? about.birthDate : undefined} />
          <TextField label="Height (cm)" value={height} onChangeText={setHeight} keyboardType="decimal-pad" error={showErrors ? about.height : undefined} />
          <TextField label="Current weight (kg)" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" error={showErrors ? about.weight : undefined} />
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
                <Text variant="caption">Healthy weight for your height: {p.healthy_weight_range_kg[0]}–{p.healthy_weight_range_kg[1]} kg</Text>
              </Card>
              {p.warnings.map((m) => <Card key={m}><Text>{m}</Text></Card>)}
              {!underweight ? (
                <>
                  <TextField label="Target weight (kg)" value={target} onChangeText={setTarget} keyboardType="decimal-pad"
                    hint={p.loss_recommended ? `Suggested: ${p.suggested_target_kg} kg, a realistic first goal.` : "You're already in a healthy range. Choose a small goal if you like."}
                    error={t && p.target_error ? p.target_error : undefined} />
                  {targetOk && p.estimated_date_at_recommended_pace ? (
                    <Card>
                      <Text variant="caption">At a steady pace ({p.recommended_pace_kg_per_week} kg a week)</Text>
                      <Text variant="heading">Lose {p.kg_to_lose} kg by {formatLongDate(p.estimated_date_at_recommended_pace)}</Text>
                      <Text variant="caption">You'll pick your pace in a moment, and the date will adjust.</Text>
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
            <OptionCard key={o.value} title={o.title} description={o.description} selected={activity === o.value} onPress={() => { setActivity(o.value); setPace(null); }} />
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
            <Text>Pace is how many kilograms you aim to lose each week.</Text>
            <Text muted>A slower pace needs a smaller daily calorie cut, so it is easier to stick to. Faster is possible but harder, and we never go below a safe minimum of calories.</Text>
          </Card>
          <QueryState loading={preview.isPending} error={preview.error} onRetry={preview.refetch} />
          {p?.paces.map((x) => (
            <OptionCard
              key={x.weekly_loss_kg}
              title={paceLabel(x.weekly_loss_kg)}
              badge={x.recommended ? "Recommended" : undefined}
              selected={pace === x.weekly_loss_kg}
              onPress={() => setPace(x.weekly_loss_kg)}
              description={`${x.daily_calories} kcal a day${x.target_date ? ` · reach ${p.target_weight_kg} kg by ${formatLongDate(x.target_date)} (${formatWeeks(x.weeks)})` : ""}`}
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

      {step === 5 && saved ? <PlanSummary saved={saved} targetKg={t ?? 0} email={user?.email ?? ""} confirmed={!!user?.email_confirmed} waterMl={profile?.water_target_ml} onDone={() => router.replace("/")} edit={!!edit} /> : null}
    </Screen>
  );
}

function PlanSummary({ saved, targetKg, email, confirmed, waterMl, onDone, edit }: {
  saved: { calories: number; date: string | null; pace: number }; targetKg: number; email: string; confirmed: boolean; waterMl?: number; onDone: () => void; edit: boolean;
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
        <Text muted>Target {targetKg} kg by {formatLongDate(saved.date)}, losing about {saved.pace} kg a week.</Text>
      </Card>
      {waterMl ? (
        <Card>
          <Text variant="caption">Daily water</Text>
          <Text variant="heading">{(waterMl / 1000).toFixed(1).replace(/\.0$/, "")} L</Text>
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
