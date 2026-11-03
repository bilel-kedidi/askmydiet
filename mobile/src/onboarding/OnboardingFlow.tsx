import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { api, ApiError } from "@/api/client";
import { useCreateWeighIn, useGoalPreview, useProfile, useUpdateAccount, useUpdateProfile } from "@/api/hooks";
import { ProjectionChart } from "@/ui/ProjectionChart";
import type { ActivityLevel, GoalPace, GoalPreviewParams, GoalType, Profile, Sex, UnitSystem } from "@/api/types";
import { errorMessage, fieldErrors, parseNumber } from "@/lib/forms";
import { ACTIVITY_OPTIONS, GOAL_OPTIONS, formatLongDate, formatWeeks, goalVerb, useDebounced, validateAboutYou } from "@/lib/goal";
import { cmToFtIn, defaultUnits, formatVolume, formatWeight, ftInToCm, round1, weightFromInput, weightInput, weightLabel } from "@/lib/units";
import { useAuth } from "@/stores/auth";
import { Button, Card, ErrorText, QueryState, Row, Screen, Segmented, Text, TextField, spacing, useTheme } from "@/ui";
import { LegalLinks } from "@/ui/LegalLinks";
import { Ruler } from "@/ui/Ruler";
import { ChoiceCard, DateField, OptionCard, StepHeader } from "@/ui/Wizard";

const TOTAL = 5;

/**
 * The goal setup as five short steps: first-run (signed in), "Edit goal & profile" (`edit`), or the guest version
 * (`guest`) that runs before the account exists and ends by creating it. Nothing leaves the device until that last step.
 */
export function OnboardingFlow({ guest = false, edit = false }: { guest?: boolean; edit?: boolean }) {
  const { t: tr } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { data: profile } = useProfile(!guest);
  const update = useUpdateProfile();
  const createWeighIn = useCreateWeighIn();
  const user = useAuth((s) => s.user);
  const setUser = useAuth((s) => s.setUser);
  const updateAccount = useUpdateAccount();
  const signup = useAuth((s) => s.signup);

  const [step, setStep] = useState(1);
  const [units, setUnits] = useState<UnitSystem>(user?.unit_system ?? defaultUnits());
  const [goalType, setGoalType] = useState<GoalType>(profile?.goal_type ?? "lose");
  const [sex, setSex] = useState<Sex | null>(profile?.sex ?? null);
  const [birthDate, setBirthDate] = useState(profile?.birth_date ?? "1990-01-01");
  // The rulers start at a typical value so there is always something to adjust from.
  const [height, setHeight] = useState(profile?.height_cm != null ? String(profile.height_cm) : "170");
  const [feet, setFeet] = useState(profile?.height_cm != null ? String(cmToFtIn(profile.height_cm).ft) : "5");
  const [inches, setInches] = useState(profile?.height_cm != null ? String(cmToFtIn(profile.height_cm).inches) : "7");
  const [weight, setWeight] = useState(weightInput(profile?.start_weight_kg, units) || (units === "metric" ? "70" : "155"));
  const [target, setTarget] = useState(weightInput(profile?.target_weight_kg, units));
  const [activity, setActivity] = useState<ActivityLevel | null>(profile?.activity_level ?? null);
  const [pace, setPace] = useState<number | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [accountName, setAccountName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [accountError, setAccountError] = useState<unknown>(null);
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

  const profileFields = (): Partial<Profile> | null =>
    !chosen || !sex || !activity || !h || !w || (goalType !== "maintain" && !t)
      ? null
      : {
          goal_type: goalType, sex, birth_date: birthDate, height_cm: h, activity_level: activity, start_weight_kg: w,
          target_weight_kg: goalType === "maintain" ? w : t, target_date: goalType === "maintain" ? null : chosen.target_date,
          daily_calorie_target: chosen.daily_calories,
        };

  // Guest: create the account, then save the plan with the new token before the app switches to the signed-in screens.
  const createAccount = async () => {
    const fields = profileFields();
    if (!fields || !w) return;
    setCreating(true);
    setAccountError(null);
    try {
      await signup({
        email: email.trim(), password, name: accountName.trim(), unitSystem: units,
        beforeStart: async () => {
          try {
            await api.patch("/profile", { profile: fields });
            await api.post("/weigh_ins", { weigh_in: { weight_kg: w } }).catch(() => {});
          } catch {
            // The account exists; the first-run setup asks again if the plan could not be saved.
          }
        },
      });
    } catch (e) {
      setAccountError(e);
      setCreating(false);
    }
  };

  const save = async () => {
    const fields = profileFields();
    if (!fields || !chosen || !w) return;
    setSaveError(null);
    try {
      await update.mutateAsync(fields);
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
      <Button title={tr("onboarding.continue")} onPress={next} disabled={!targetOk} />
    ) : step === 3 ? (
      <Button title={tr("onboarding.continue")} onPress={next} disabled={!activity} />
    ) : step === 4 ? (
      <Button title={tr("onboarding.createPlan")} onPress={guest ? () => setStep(5) : save} disabled={!chosen} loading={update.isPending} />
    ) : guest ? (
      <Button title={tr("auth.createAccount")} onPress={createAccount} loading={creating} disabled={!email || password.length < 8} />
    ) : (
      <Button title={edit ? tr("common.done") : tr("onboarding.startPlan")} onPress={() => router.replace("/")} />
    );

  return (
    <Screen footer={footer}>
      {guest ? <View style={{ height: insets.top }} /> : null}
      {step === 1 ? (
        <>
          <StepHeader step={1} total={TOTAL} title={tr("onboarding.aboutYou")} subtitle={tr("onboarding.aboutYouSub")} onBack={edit ? back : undefined} />
          <Segmented<UnitSystem> value={units} onChange={switchUnits} options={[{ value: "metric", label: tr("onboarding.metric") }, { value: "imperial", label: tr("onboarding.us") }]} />

          <Card>
            <Text variant="heading">{tr("onboarding.sex")}</Text>
            <View style={{ flexDirection: "row", gap: spacing.md }}>
              <ChoiceCard title={tr("onboarding.female")} icon="woman" selected={sex === "female"} onPress={() => setSex("female")} />
              <ChoiceCard title={tr("onboarding.male")} icon="man" selected={sex === "male"} onPress={() => setSex("male")} />
            </View>
            {showErrors && about.sex ? <ErrorText>{about.sex}</ErrorText> : null}
          </Card>

          <Card>
            <DateField label={tr("onboarding.birthDate")} value={birthDate} onChange={setBirthDate} error={showErrors ? about.birthDate : undefined} />
          </Card>

          <Card>
            <Row>
              <Text variant="heading">{tr("onboarding.heightTitle")}</Text>
              <Text variant="heading" style={{ color: theme.blue }}>{units === "metric" ? `${height || "—"} cm` : `${feet || 0}′${inches || 0}″`}</Text>
            </Row>
            {units === "metric" ? (
              <Ruler value={parseNumber(height) ?? 170} min={100} max={230} accessibilityLabel={tr("onboarding.heightCm")} onChange={(v) => setHeight(String(v))} />
            ) : (
              <Ruler
                value={(Number(feet) || 0) * 12 + (Number(inches) || 0)} min={40} max={90} majorEvery={12} label={(v) => `${Math.floor(v / 12)}′`}
                accessibilityLabel={tr("onboarding.heightFt")} onChange={(v) => { setFeet(String(Math.floor(v / 12))); setInches(String(v % 12)); }}
              />
            )}
            {showErrors && about.height ? <ErrorText>{about.height}</ErrorText> : null}
          </Card>

          <Card>
            <Row>
              <Text variant="heading">{tr("onboarding.weightTitle")}</Text>
              <Text variant="heading" style={{ color: theme.blue }}>{weight || "—"} {weightLabel(units)}</Text>
            </Row>
            {units === "metric" ? (
              <Ruler value={parseNumber(weight) ?? 70} min={30} max={250} step={0.5} majorEvery={20} accessibilityLabel={tr("onboarding.currentWeight", { unit: weightLabel(units) })} onChange={(v) => setWeight(String(v))} />
            ) : (
              <Ruler value={parseNumber(weight) ?? 155} min={66} max={550} majorEvery={10} accessibilityLabel={tr("onboarding.currentWeight", { unit: weightLabel(units) })} onChange={(v) => setWeight(String(v))} />
            )}
            {showErrors && about.weight ? <ErrorText>{about.weight}</ErrorText> : null}
          </Card>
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

      {step === 5 && guest && chosen ? (
        <AccountStep
          plan={{ calories: chosen.daily_calories, date: chosen.target_date, pace: chosen.weekly_kg, goal: goalType }} targetKg={goalType === "maintain" ? (w ?? 0) : (t ?? 0)} units={units}
          name={accountName} onName={setAccountName} email={email} onEmail={setEmail} password={password} onPassword={setPassword} error={accountError} onBack={back}
        />
      ) : null}
      {step === 5 && !guest && saved ? <PlanSummary saved={saved} targetKg={goalType === "maintain" ? (w ?? 0) : (t ?? 0)} units={units} email={user?.email ?? ""} confirmed={!!user?.email_confirmed} waterMl={profile?.water_target_ml} edit={!!edit} /> : null}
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

function AccountStep({ plan, targetKg, units, name, onName, email, onEmail, password, onPassword, error, onBack }: {
  plan: { calories: number; date: string | null; pace: number; goal: GoalType }; targetKg: number; units: UnitSystem;
  name: string; onName: (v: string) => void; email: string; onEmail: (v: string) => void; password: string; onPassword: (v: string) => void; error: unknown; onBack: () => void;
}) {
  const { t: tr } = useTranslation();
  const fe = fieldErrors(error);
  return (
    <>
      <StepHeader step={TOTAL} total={TOTAL} title={tr("onboarding.accountTitle")} subtitle={tr("onboarding.accountSub")} onBack={onBack} />
      <Card>
        <Text variant="caption">{tr("onboarding.dailyCalories")}</Text>
        <Text style={{ fontSize: 36, fontWeight: "700" }}>{plan.calories}<Text muted> {tr("onboarding.kcal")}</Text></Text>
        <Text muted>
          {plan.goal === "maintain"
            ? tr("onboarding.keepAround", { weight: formatWeight(targetKg, units) })
            : tr(plan.goal === "gain" ? "onboarding.targetGain" : "onboarding.targetLose", { weight: formatWeight(targetKg, units), date: formatLongDate(plan.date), pace: formatWeight(plan.pace, units) })}
        </Text>
      </Card>
      <Card>
        <TextField label={tr("auth.nameOptional")} value={name} onChangeText={onName} autoCapitalize="words" autoComplete="name" />
        <TextField label={tr("auth.email")} value={email} onChangeText={onEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" error={fe.email} />
        <TextField label={tr("auth.password")} value={password} onChangeText={onPassword} secureTextEntry autoComplete="new-password" hint={tr("auth.min8")} error={fe.password} />
        {error && !Object.keys(fe).length ? <ErrorText>{errorMessage(error)}</ErrorText> : null}
      </Card>
      <LegalLinks />
    </>
  );
}
