import { CameraView, useCameraPermissions } from "expo-camera";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Image, View } from "react-native";

import { estimateMeal } from "@/api/meals";
import { useQueryClient } from "@tanstack/react-query";

import { keys, useCreateMeal, useSubscription } from "@/api/hooks";
import { ApiError } from "@/api/client";
import type { MealEstimateResponse, MealType } from "@/api/types";
import { errorMessage, fieldErrors, numStr, parseNumber } from "@/lib/forms";
import { pickMealPhoto } from "@/lib/photo";
import { lookupBarcode, ProductNotFound, scaleProduct, type Product } from "@/lib/barcode";
import { estimateMeter } from "@/lib/plan";
import { Button, ButtonRow, Card, ErrorText, Screen, Segmented, Text, TextField, spacing, useTheme } from "@/ui";
import { LimitCard } from "@/ui/LimitCard";

const TYPE_VALUES: MealType[] = ["breakfast", "lunch", "dinner", "snack"];
type Mode = "photo" | "describe" | "scan" | "manual";

function guessType(): MealType {
  const h = new Date().getHours();
  return h < 11 ? "breakfast" : h < 15 ? "lunch" : h < 18 ? "snack" : "dinner";
}

export default function AddMeal() {
  const params = useLocalSearchParams<{ plan_item_id?: string; name?: string; calories?: string; meal_type?: string; protein_g?: string; carbs_g?: string; fat_g?: string; date?: string }>();
  const router = useRouter();
  const t = useTheme();
  const { t: tr } = useTranslation();
  const TYPES = TYPE_VALUES.map((value) => ({ value, label: tr(`screens.mealType.${value}`) }));
  const create = useCreateMeal();
  const qc = useQueryClient();
  const prefilled = !!params.name; // came from a plan item: just confirm

  const [mode, setMode] = useState<Mode>(prefilled ? "manual" : "photo");
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [result, setResult] = useState<MealEstimateResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState<{ reason: string; retryAfter?: number; upgrade: boolean } | null>(null);
  const sub = useSubscription().data;
  const meter = sub ? estimateMeter(sub) : null;
  // Also shown up front when today's estimates are already used up, so nobody finds out only after taking a photo.
  const limitCard = limit && limit.reason !== "burst" ? limit : meter?.reached ? { retryAfter: undefined, upgrade: !sub!.premium } : null;

  const [mealType, setMealType] = useState<MealType>(TYPE_VALUES.some((x) => x === params.meal_type) ? (params.meal_type as MealType) : guessType());
  const [name, setName] = useState(params.name ?? "");
  const [calories, setCalories] = useState(params.calories ?? "");
  const [protein, setProtein] = useState(params.protein_g ?? "");
  const [carbs, setCarbs] = useState(params.carbs_g ?? "");
  const [fat, setFat] = useState(params.fat_g ?? "");
  const fe = fieldErrors(create.error);

  // Barcode scan: the product's values are per 100 g; the user says how much they ate and the fields follow.
  const [camera, requestCamera] = useCameraPermissions();
  const [product, setProduct] = useState<Product | null>(null);
  const [grams, setGrams] = useState("");
  const [looking, setLooking] = useState(false);

  const applyGrams = (p: Product, value: string) => {
    setGrams(value);
    const g = parseNumber(value);
    if (g === undefined || g <= 0) return;
    const s = scaleProduct(p, g);
    setCalories(String(s.calories));
    setProtein(numStr(s.protein_g));
    setCarbs(numStr(s.carbs_g));
    setFat(numStr(s.fat_g));
  };

  const onBarcode = async (code: string) => {
    if (looking || product) return;
    setLooking(true);
    setError(null);
    try {
      const p = await lookupBarcode(code);
      setProduct(p);
      setName(p.name);
      applyGrams(p, String(p.servingG ?? 100));
    } catch (e) {
      setError(e instanceof ProductNotFound ? tr("forms.addMeal.productNotFound") : tr("forms.addMeal.lookupFailed"));
    } finally {
      // A short pause so the same code isn't read again at once.
      setTimeout(() => setLooking(false), 1500);
    }
  };

  const reset = (m: Mode) => {
    setMode(m);
    setProduct(null);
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
      setError(tr("forms.addMeal.photoFail"));
    }
  };

  const estimate = async () => {
    setBusy(true);
    setError(null);
    try {
      setLimit(null);
      const r = await estimateMeal({ photoUri: mode === "photo" ? photoUri : null, description: text });
      setResult(r);
      setName(r.estimate.name);
      setCalories(String(r.estimate.calories));
      setProtein(numStr(r.estimate.protein_g));
      setCarbs(numStr(r.estimate.carbs_g));
      setFat(numStr(r.estimate.fat_g));
      setMealType(r.estimate.meal_type);
      void qc.invalidateQueries({ queryKey: keys.subscription });
    } catch (e) {
      const hit = e instanceof ApiError ? e.limit : null;
      setLimit(hit);
      void qc.invalidateQueries({ queryKey: keys.subscription });
      setError(hit ? (hit.reason === "burst" ? tr("forms.limit.burst") : tr("forms.addMeal.estimateLimit")) : errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    create.mutate(
      {
        plan_item_id: params.plan_item_id || null, ...(params.date ? { eaten_on: params.date } : {}), meal_type: mealType, name: name.trim(), calories: parseNumber(calories),
        protein_g: parseNumber(protein) ?? null, carbs_g: parseNumber(carbs) ?? null, fat_g: parseNumber(fat) ?? null,
        calorie_source: result ? "estimated" : "manual",
        estimate_details: result ? { confidence: result.estimate.confidence, notes: result.estimate.notes, items: result.estimate.items } : {},
        photo_signed_id: result?.photo_signed_id ?? null,
      },
      { onSuccess: () => router.back() },
    );

  const canEstimate = mode === "photo" ? !!photoUri : text.trim().length > 2;
  const showForm = mode === "manual" || !!result || !!product;

  return (
    <Screen>
      {!prefilled ? (
        <Segmented<Mode> value={mode} onChange={reset} options={[{ value: "photo", label: tr("forms.addMeal.photo") }, { value: "describe", label: tr("forms.addMeal.describe") }, { value: "scan", label: tr("forms.addMeal.scan") }, { value: "manual", label: tr("forms.addMeal.manual") }]} />
      ) : null}

      {mode === "photo" && !result ? (
        <>
          {photoUri ? <Image source={{ uri: photoUri }} style={{ width: "100%", height: 220, borderRadius: 14 }} accessibilityLabel={tr("forms.addMeal.mealPhoto")} /> : (
            <Card><Text muted>{tr("forms.addMeal.takeOrChoose")}</Text></Card>
          )}
          <ButtonRow>
            <Button title={tr("forms.addMeal.takePhoto")} variant={photoUri ? "secondary" : "primary"} onPress={() => pick("camera")} />
            <Button title={tr("forms.addMeal.choosePhoto")} variant="secondary" onPress={() => pick("library")} />
          </ButtonRow>
          {photoUri ? <TextField label={tr("forms.addMeal.anythingToAdd")} value={text} onChangeText={setText} placeholder={tr("forms.addMeal.addPlaceholder")} autoCapitalize="sentences" /> : null}
        </>
      ) : null}

      {mode === "describe" && !result ? (
        <TextField label={tr("forms.addMeal.whatDidYouEat")} value={text} onChangeText={setText} placeholder={tr("forms.addMeal.describePlaceholder")} multiline autoCapitalize="sentences" style={{ minHeight: 90, textAlignVertical: "top" }} />
      ) : null}

      {mode === "scan" && !product ? (
        camera?.granted ? (
          <>
            <View style={{ height: 260, borderRadius: 14, overflow: "hidden" }}>
              <CameraView
                style={{ flex: 1 }}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e"] }}
                onBarcodeScanned={({ data }) => void onBarcode(data)}
                accessibilityLabel={tr("forms.addMeal.scanHint")}
              />
            </View>
            <Text muted>{looking ? tr("forms.addMeal.lookingUp") : tr("forms.addMeal.scanHint")}</Text>
          </>
        ) : (
          <>
            <Card><Text muted>{tr("forms.addMeal.cameraNeeded")}</Text></Card>
            <Button title={tr("forms.addMeal.allowCamera")} onPress={() => void requestCamera()} />
          </>
        )
      ) : null}

      {mode === "scan" && product ? (
        <Card>
          <Text variant="caption">{tr("forms.addMeal.scanned", { kcal: Math.round(product.per100.kcal) })}</Text>
          <TextField label={tr("forms.addMeal.amountGrams")} value={grams} onChangeText={(v) => applyGrams(product, v)} keyboardType="decimal-pad" hint={product.servingG ? tr("forms.addMeal.servingHint", { g: product.servingG }) : undefined} />
          <Button title={tr("forms.addMeal.scanAnother")} variant="secondary" onPress={() => reset("scan")} />
        </Card>
      ) : null}

      {mode !== "manual" && mode !== "scan" && !result ? (
        busy ? (
          <Card><View style={{ flexDirection: "row", gap: spacing.md, alignItems: "center" }}><ActivityIndicator /><Text muted>{tr("forms.addMeal.estimating")}</Text></View></Card>
        ) : (
          <Button title={tr("forms.addMeal.estimateCalories")} onPress={estimate} disabled={!canEstimate} />
        )
      ) : null}

      {result ? (
        <>
          {photoUri && mode === "photo" ? <Image source={{ uri: photoUri }} style={{ width: "100%", height: 160, borderRadius: 14 }} accessibilityLabel={tr("forms.addMeal.mealPhoto")} /> : null}
          <Card>
            <Text variant="caption">{tr("forms.addMeal.estimateHeader", { level: tr(`forms.addMeal.confidence.${result.estimate.confidence}`) })}</Text>
            {result.estimate.protein_g != null || result.estimate.carbs_g != null || result.estimate.fat_g != null ? (
              <Text variant="caption">{tr("nutrition.estimateMacros", { p: numStr(result.estimate.protein_g) || "–", c: numStr(result.estimate.carbs_g) || "–", f: numStr(result.estimate.fat_g) || "–" })}</Text>
            ) : null}
            {result.estimate.items.map((i, k) => (
              <View key={k} style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
                <Text style={{ flex: 1 }}>{i.name}<Text variant="caption">{i.portion ? `  ${i.portion}` : ""}</Text></Text>
                <Text muted>{i.calories}</Text>
              </View>
            ))}
            {result.estimate.notes ? <Text variant="caption" style={{ color: t.warn }}>{result.estimate.notes}</Text> : null}
            <Text variant="caption">{tr("forms.addMeal.estimateNote")}</Text>
          </Card>
        </>
      ) : null}

      <ErrorText>{error}</ErrorText>
      {limitCard ? <LimitCard kind="estimate" upgrade={limitCard.upgrade} retryAfter={limitCard.retryAfter} premiumLimit={sub?.premium_limits.estimates_per_day} /> : null}
      {meter && sub && !sub.premium && !meter.reached && (mode === "photo" || mode === "describe") ? <Text variant="caption">{tr("forms.limit.estimatesLeft", { left: meter.left })}</Text> : null}

      {showForm ? (
        <>
          <Segmented<MealType> value={mealType} onChange={setMealType} options={TYPES} />
          <TextField label={tr("forms.addMeal.meal")} value={name} onChangeText={setName} autoCapitalize="sentences" error={fe.name} />
          <TextField label={tr("forms.addMeal.calories")} value={calories} onChangeText={setCalories} keyboardType="number-pad" error={fe.calories} />
          <Text variant="caption">{tr("nutrition.optional")}</Text>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <View style={{ flex: 1 }}><TextField label={tr("nutrition.proteinField")} value={protein} onChangeText={setProtein} keyboardType="decimal-pad" error={fe.protein_g} /></View>
            <View style={{ flex: 1 }}><TextField label={tr("nutrition.carbsField")} value={carbs} onChangeText={setCarbs} keyboardType="decimal-pad" error={fe.carbs_g} /></View>
            <View style={{ flex: 1 }}><TextField label={tr("nutrition.fatField")} value={fat} onChangeText={setFat} keyboardType="decimal-pad" error={fe.fat_g} /></View>
          </View>
          {create.error && !Object.keys(fe).length ? <ErrorText>{errorMessage(create.error)}</ErrorText> : null}
          {fe.photo ? <ErrorText>{fe.photo}</ErrorText> : null}
          <ButtonRow>
            {result ? <Button title={tr("forms.tryAgain")} variant="secondary" onPress={() => { setResult(null); setError(null); }} /> : <View />}
            <Button title={tr("forms.addMeal.saveMeal")} onPress={save} loading={create.isPending} disabled={!name.trim() || parseNumber(calories) === undefined} />
          </ButtonRow>
        </>
      ) : null}
    </Screen>
  );
}
