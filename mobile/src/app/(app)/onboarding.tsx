import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { api, ApiError } from "@/api/client";
import { useCreateWeighIn, useGoalPreview, useProfile, useUpdateAccount, useUpdateProfile } from "@/api/hooks";
import { ProjectionChart } from "@/ui/ProjectionChart";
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
  const { t: tr } = useTranslation();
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
      <Button title={tr("onboarding.continue")} onPress={next} />
    ) : step === 2 ? (
      <ButtonRow>
        <Button title={tr("onboarding.back")} variant="secondary" onPress={back} />
        <Button title={tr("onboarding.continue")} onPress={next} disabled={!targetOk} />
      </ButtonRow>
    ) : step === 3 ? (
      <ButtonRow>
        <Button title={tr("onboarding.back")} variant="secondary" onPress={back} />
        <Button title={tr("onboarding.continue")} onPress={next} disabled={!activity} />
      </ButtonRow>
    ) : step === 4 ? (
      <ButtonRow>
        <Button title={tr("onboarding.back")} variant="secondary" onPress={back} />
        <Button title={tr("onboarding.createPlan")} onPress={save} disabled={!chosen} loading={update.isPending} />
      </ButtonRow>
    ) : (
      <Button title={edit ? tr("common.done") : tr("onboarding.startPlan")} onPress={() => router.replace("/")} />
    );

  return (
    <Screen footer={footer}>
      {step === 1 ? (
        <>
          <StepHeader step={1} total={TOTAL} title={tr("onboarding.aboutYou")} subtitle={tr("onboarding.aboutYouSub")} />
          <Segmented<UnitSystem> label={tr("onboarding.units")} value={units} onChange={switchUnits} options={[{ value: "metric", label: tr("onboarding.metric") }, { value: "imperial", label: tr("onboarding.us") }]} />
          <Segmented<Sex> label={tr("onboarding.sex")} value={sex} onChange={setSex} options={[{ value: "female", label: tr("onboarding.female") }, { value: "male", label: tr("onboarding.male") }]} />
          {showErrors && about.sex ? <ErrorText>{about.sex}</ErrorText> : null}
          <DateField label={tr("onboarding.birthDate")} value={birthDate} onChange={setBirthDate} error={showErrors ? about.birthDate : undefined} />
          {units === "metric" ? (
            <TextField label={tr("onboarding.heightCm")} value={height} onChangeText={setHeight} keyboardType="decimal-pad" error={showErrors ? about.height : undefined} />
          ) : (
            <View style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: "row", gap: spacing.md }}>
                <View style={{ flex: 1 }}><TextField label={tr("onboarding.heightFt")} value={feet} onChangeText={setFeet} keyboardType="number-pad" /></View>
                <View style={{ flex: 1 }}><TextField label={tr("onboarding.inches")} value={inches} onChangeText={setInches} keyboardType="number-pad" /></View>
              </View>
              {showErrors && about.height ? <ErrorText>{about.height}</ErrorText> : null}
            </View>
          )}
          <TextField label={tr("onboarding.currentWeight", { unit: weightLabel(units) })} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" error={showErrors ? about.weight : undefined} />
        </>
      ) : null}

      {step === 2 ? (
        <>
          <StepHeader step={2} total={TOTAL} title={tr("onboarding.goalTitle")} subtitle={tr("onboarding.goalSub")} />
          {GOAL_OPTIONS.map((o) => (
            <OptionCard key={o.value} icon={o.icon as never} title={o.title} description={o.description} selected={goalType === o.value} onPress={() => chooseGoal(o.value)} />
          ))}
          <QueryState loading={preview.isPending} error={preview.error} onRetry={preview.refetch} />
          {p ? (
            <>
              <Card>
                <Text muted>{tr(`onboarding.bmi.${["healthy", "underweight", "overweight", "obese"].includes(p.bmi_category) ? p.bmi_category : "overweight"}`, { bmi: p.bmi })}</Text>
                <Text variant="caption">{tr("onboarding.healthyRange", { min: formatWeight(p.healthy_weight_range_kg[0], units), max: formatWeight(p.healthy_weight_range_kg[1], units) })}</Text>
              </Card>
              {p.warnings.map((m) => <Card key={m}><Text>{m}</Text></Card>)}
              {goalType === "maintain" ? (
                <Card>
                  <Text variant="heading">{tr("onboarding.keepWeight", { weight: formatWeight(w, units) })}</Text>
                  <Text muted>{tr("onboarding.keepWeightSub")}</Text>
                </Card>
              ) : !blocked ? (
                <>
                  {p.target_options.length > 0 ? (
                    <View style={{ gap: spacing.sm }}>
                      <Text variant="caption">{tr("onboarding.chooseGoal")}</Text>
                      {p.target_options.map((o) => (
                        <OptionCard
                          key={o.label}
                          title={`${o.label}: ${formatWeight(o.weight_kg, units)}`}
                          description={tr("onboarding.change", { verb: goalVerb(goalType), weight: formatWeight(round1(Math.abs((w ?? 0) - o.weight_kg)), units) })}
                          selected={t !== undefined && Math.abs(t - o.weight_kg) < 0.05}
                          onPress={() => setTarget(weightInput(o.weight_kg, units))}
                        />
                      ))}
                    </View>
                  ) : null}
                  <TextField label={tr("onboarding.targetWeight", { unit: weightLabel(units) })} value={target} onChangeText={setTarget} keyboardType="decimal-pad"
                    hint={p.goal_recommended ? tr("onboarding.hintRecommended") : tr("onboarding.hintHealthy")}
                    error={t && p.target_error ? p.target_error : undefined} />
                  {targetOk && p.estimated_date_at_recommended_pace ? (
                    <Card>
                      <Text variant="caption">{tr("onboarding.steadyPace", { pace: formatWeight(p.recommended_pace_kg_per_week, units) })}</Text>
                      <Text variant="heading">{tr("onboarding.goalBy", { verb: goalVerb(goalType), weight: formatWeight(p.kg_to_change, units), date: formatLongDate(p.estimated_date_at_recommended_pace) })}</Text>
                      {w ? <ProjectionChart startKg={w} targetKg={p.target_weight_kg} endDate={p.estimated_date_at_recommended_pace} units={units} /> : null}
                      <Text variant="caption">{tr("onboarding.chartNote")}</Text>
                      <Text variant="caption">{goalType === "lose" && p.kg_to_change > (w ?? 0) * 0.2 ? tr("onboarding.bigGoal") : tr("onboarding.pickPace")}</Text>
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
          <StepHeader step={3} total={TOTAL} title={tr("onboarding.activityTitle")} subtitle={tr("onboarding.activitySub")} />
          {ACTIVITY_OPTIONS.map((o) => (
            <OptionCard key={o.value} icon={o.icon as never} title={o.title} description={o.description} selected={activity === o.value} onPress={() => { setActivity(o.value); setPace(null); }} />
          ))}
        </>
      ) : null}

      {step === 4 ? (
        <>
          <StepHeader step={4} total={TOTAL} title={goalType === "maintain" ? tr("onboarding.paceTitleMaintain") : tr("onboarding.paceTitle")} />
          <Card>
            {goalType === "maintain" ? (
              <>
                <Text>{tr("onboarding.maintainExplain1")}</Text>
                <Text muted>{tr("onboarding.maintainExplain2")}</Text>
              </>
            ) : goalType === "gain" ? (
              <>
                <Text>{tr("onboarding.gainExplain1")}</Text>
                <Text muted>{tr("onboarding.gainExplain2")}</Text>
              </>
            ) : (
              <>
                <Text>{tr("onboarding.loseExplain1")}</Text>
                <Text muted>{tr("onboarding.loseExplain2")}</Text>
              </>
            )}
          </Card>
          <QueryState loading={preview.isPending} error={preview.error} onRetry={preview.refetch} />
          {goalType !== "maintain" && p && w && chosen?.target_date ? (
            <Card>
              <ProjectionChart startKg={w} targetKg={p.target_weight_kg} endDate={chosen.target_date} units={units} />
              <Text variant="caption">{tr("onboarding.chartNote")}</Text>
            </Card>
          ) : null}
          {p?.paces.map((x) => (
            <OptionCard
              key={x.weekly_kg}
              title={goalType === "maintain" ? tr("onboarding.maintainTitle") : tr("onboarding.paceOption", { verb: goalVerb(goalType), weight: formatWeight(x.weekly_kg, units) })}
              badge={x.recommended ? tr("onboarding.recommended") : undefined}
              selected={pace === x.weekly_kg}
              onPress={() => setPace(x.weekly_kg)}
              description={goalType === "maintain" ? tr("onboarding.maintainDesc", { kcal: x.daily_calories }) : x.target_date ? tr("onboarding.paceDescDate", { kcal: x.daily_calories, weight: formatWeight(p.target_weight_kg, units), date: formatLongDate(x.target_date), duration: formatWeeks(x.weeks) }) : tr("onboarding.paceDesc", { kcal: x.daily_calories })}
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
  const { t: tr } = useTranslation();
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
      <StepHeader step={5} total={TOTAL} title={tr("onboarding.ready")} subtitle={tr("onboarding.readySub")} />
      <Card>
        <Text variant="caption">{tr("onboarding.dailyCalories")}</Text>
        <Text style={{ fontSize: 36, fontWeight: "700" }}>{saved.calories}<Text muted> {tr("onboarding.kcal")}</Text></Text>
        <Text muted>
          {saved.goal === "maintain"
            ? tr("onboarding.keepAround", { weight: formatWeight(targetKg, units) })
            : tr(saved.goal === "gain" ? "onboarding.targetGain" : "onboarding.targetLose", { weight: formatWeight(targetKg, units), date: formatLongDate(saved.date), pace: formatWeight(saved.pace, units) })}
        </Text>
      </Card>
      {waterMl ? (
        <Card>
          <Text variant="caption">{tr("onboarding.dailyWater")}</Text>
          <Text variant="heading">{formatVolume(waterMl, units)}</Text>
        </Card>
      ) : null}
      {!confirmed ? (
        <Card>
          <Text variant="heading">{tr("onboarding.confirmEmail")}</Text>
          <Text muted>{tr("onboarding.confirmSub", { email })}</Text>
          {sent ? <Text variant="caption">{tr("onboarding.resent")}</Text> : <Button title={tr("onboarding.resend")} variant="secondary" onPress={resend} />}
          <ErrorText>{error}</ErrorText>
        </Card>
      ) : null}
      <Text variant="caption" style={{ marginTop: spacing.xs }}>{tr("onboarding.changeLater")}</Text>
    </>
  );
}
