import { CameraView, useCameraPermissions } from "expo-camera";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Image, Pressable, TextInput, View } from "react-native";

import { estimateMeal } from "@/api/meals";
import { useQueryClient } from "@tanstack/react-query";

import { keys, useCreateMeal, useCreateSavedFood, useDeleteSavedFood, useMeals, useMealsOn, useSavedFoods, useSubscription } from "@/api/hooks";
import { ApiError } from "@/api/client";
import type { MealEstimateResponse, MealType, SavedFood } from "@/api/types";
import { addDays, formatDay, toISODate } from "@/lib/dates";
import { errorMessage, fieldErrors, numStr, parseNumber } from "@/lib/forms";
import { favoriteMeals, type Favorite } from "@/lib/meals";
import { pickMealPhoto } from "@/lib/photo";
import { lookupBarcode, ProductNotFound, scaleProduct, searchProducts, type Product } from "@/lib/barcode";
import { estimateMeter } from "@/lib/plan";
import { Button, ButtonRow, Card, ErrorText, Screen, Segmented, Text, TextField, spacing, useTheme } from "@/ui";
import { LimitCard } from "@/ui/LimitCard";

const TYPE_VALUES: MealType[] = ["breakfast", "lunch", "dinner", "snack"];
type Mode = "photo" | "describe" | "search" | "scan" | "manual" | "foods";

function AiTag() {
  const t = useTheme();
  return <Text variant="caption" style={{ color: t.primary }}>{"  "}{useTranslation().t("forms.addMeal.aiTag")}</Text>;
}

function guessType(): MealType {
  const h = new Date().getHours();
  return h < 11 ? "breakfast" : h < 15 ? "lunch" : h < 18 ? "snack" : "dinner";
}

/** A batch that is eaten up, or a food past its last day: still listed, but dimmed. */
function savedFoodDone(f: SavedFood, today: string) {
  return f.portions_left === 0 || (!!f.expires_on && f.expires_on < today);
}

/** "1 piece · 5 left · until Fri 4 Dec", from what is known about the food. */
function savedFoodNote(f: SavedFood, tr: (key: string, o?: Record<string, unknown>) => string) {
  const parts: string[] = [];
  if (f.serving) parts.push(f.serving);
  if (f.portions_left != null) parts.push(f.portions_left === 0 ? tr("forms.addMeal.foodFinished") : tr("forms.addMeal.portionsLeft", { n: f.portions_left }));
  if (f.expires_on) parts.push(tr("forms.addMeal.foodUntil", { date: formatDay(f.expires_on) }));
  return parts.join(" · ");
}

export default function AddMeal() {
  const AI = <AiTag />;
  const params = useLocalSearchParams<{ plan_item_id?: string; name?: string; calories?: string; meal_type?: string; protein_g?: string; carbs_g?: string; fat_g?: string; date?: string; photo?: string; scan?: string }>();
  const router = useRouter();
  const t = useTheme();
  const { t: tr } = useTranslation();
  const TYPES = TYPE_VALUES.map((value) => ({ value, label: tr(`screens.mealType.${value}`) }));
  const create = useCreateMeal();
  const qc = useQueryClient();
  const prefilled = !!params.name; // came from a plan item: just confirm

  const [mode, setMode] = useState<Mode>(prefilled ? "manual" : params.photo ? "photo" : params.scan ? "scan" : "search");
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

  // Food search: same per-100 g data as the scan, found by name instead of barcode.
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Product[] | null>(null);
  const [searching, setSearching] = useState(false);
  const recent = favoriteMeals(useMeals(30).data?.data ?? [], 4);

  // My foods (saved by the user) and the previous day's meals for one-tap copying.
  const savedFoods = useSavedFoods().data?.data ?? [];
  const saveFood = useCreateSavedFood();
  const deleteFood = useDeleteSavedFood();
  const [savedNow, setSavedNow] = useState(false);
  // Set when the meal comes from My foods, so a batch's portions are counted down.
  const [savedFoodId, setSavedFoodId] = useState<string | null>(null);
  const eatenOn = params.date ?? toISODate();
  const yesterday = (useMealsOn(addDays(eatenOn, -1)).data?.data ?? []).filter((m) => m.meal_type === mealType);
  const [copying, setCopying] = useState(false);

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

  const choose = (p: Product) => {
    setProduct(p);
    setName(p.name);
    applyGrams(p, String(p.servingG ?? 100));
  };

  const searchSeq = useRef(0);
  const search = async (q = query) => {
    if (q.trim().length < 2) return;
    const seq = ++searchSeq.current;
    setSearching(true);
    setError(null);
    try {
      const res = await searchProducts(q);
      if (seq === searchSeq.current) setFound(res);
    } catch {
      if (seq === searchSeq.current) {
        setFound(null);
        setError(tr("forms.addMeal.lookupFailed"));
      }
    } finally {
      if (seq === searchSeq.current) setSearching(false);
    }
  };

  // Search as you type: wait for a short pause, and drop answers for text that has since changed.
  useEffect(() => {
    if (mode !== "search") return;
    if (query.trim().length < 2) {
      searchSeq.current++;
      setSearching(false);
      return;
    }
    const id = setTimeout(() => void search(query), 400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, mode]);

  const useRecent = (f: Favorite) => {
    setMode("manual");
    setSavedFoodId(null);
    setName(f.name);
    setCalories(String(f.calories));
    setProtein(numStr(f.protein_g));
    setCarbs(numStr(f.carbs_g));
    setFat(numStr(f.fat_g));
    setMealType(f.meal_type);
  };

  const useSaved = (f: SavedFood) => {
    setMode("manual");
    setSavedFoodId(f.id);
    setName(f.name);
    setCalories(String(f.calories));
    setProtein(numStr(f.protein_g));
    setCarbs(numStr(f.carbs_g));
    setFat(numStr(f.fat_g));
  };

  const quickAdd = () => {
    reset("manual");
    setName(tr("forms.addMeal.quickAddName"));
  };

  const copyYesterday = async () => {
    if (copying) return;
    setCopying(true);
    try {
      for (const m of yesterday) {
        await create.mutateAsync({
          meal_type: m.meal_type, name: m.name, calories: m.calories, protein_g: m.protein_g, carbs_g: m.carbs_g, fat_g: m.fat_g,
          calorie_source: m.calorie_source, ...(params.date ? { eaten_on: params.date } : {}),
        });
      }
      router.back();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setCopying(false);
    }
  };

  const saveToMyFoods = () =>
    saveFood.mutate(
      { name: name.trim(), serving: null, calories: parseNumber(calories) ?? 0, protein_g: parseNumber(protein) ?? null, carbs_g: parseNumber(carbs) ?? null, fat_g: parseNumber(fat) ?? null },
      { onSuccess: () => setSavedNow(true) },
    );

  const reset = (m: Mode) => {
    setSavedNow(false);
    setSavedFoodId(null);
    setMode(m);
    setFound(null);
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

  // Launched from a meal reminder: go straight to the camera.
  useEffect(() => {
    if (params.photo) void pick("camera");
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Waiting for an estimate stops with the screen: nobody would see the answer.
  const waiting = useRef<AbortController | null>(null);
  useEffect(() => () => waiting.current?.abort(), []);

  const estimate = async () => {
    waiting.current?.abort();
    waiting.current = new AbortController();
    setBusy(true);
    setError(null);
    try {
      setLimit(null);
      const r = await estimateMeal({ photoUri: mode === "photo" ? photoUri : null, description: text, signal: waiting.current.signal });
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
        plan_item_id: params.plan_item_id || null, ...(savedFoodId ? { saved_food_id: savedFoodId } : {}), ...(params.date ? { eaten_on: params.date } : {}), meal_type: mealType, name: name.trim(), calories: parseNumber(calories),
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
      {!prefilled && mode !== "search" ? (
        <Pressable accessibilityRole="button" onPress={() => reset("search")} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start" }}>
          <Ionicons name="chevron-back" size={18} color={t.primary as string} />
          <Text style={{ color: t.primary }}>{tr("forms.addMeal.backToSearch")}</Text>
        </Pressable>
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

      {mode === "search" && !product ? (
        <>
          <View style={{ alignSelf: "flex-start", paddingVertical: 4, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: t.selectedBorder, backgroundColor: t.tint }}>
            <Text variant="caption">{tr("forms.addMeal.addingTo", { type: tr(`screens.mealType.${mealType}`) })}</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: t.border, backgroundColor: t.card }}>
            <Ionicons name="search-outline" size={20} color={t.muted as string} />
            <TextInput
              accessibilityLabel={tr("forms.addMeal.searchPlaceholder")}
              placeholder={tr("forms.addMeal.searchPlaceholder")}
              placeholderTextColor={t.muted}
              value={query}
              onChangeText={(v) => { setQuery(v); if (v.trim().length < 2) setFound(null); }}
              returnKeyType="search"
              onSubmitEditing={() => void search()}
              autoCapitalize="none"
              style={{ flex: 1, color: t.text, fontSize: 16, paddingVertical: 12 }}
            />
            {searching ? <ActivityIndicator /> : query ? (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => { setQuery(""); setFound(null); }}>
                <Ionicons name="close-circle" size={20} color={t.muted as string} />
              </Pressable>
            ) : null}
          </View>
          {found === null ? (
            <>
              <Pressable accessibilityRole="button" onPress={() => { reset("photo"); if (!meter?.reached) void pick("camera"); }} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: 14, backgroundColor: t.tint, borderWidth: 1, borderColor: t.selectedBorder }}>
                <Ionicons name="camera" size={28} color={t.primary as string} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "700" }}>{tr("forms.addMeal.snapTitle")}{AI}</Text>
                  <Text variant="caption">{tr("forms.addMeal.snapBody")}</Text>
                </View>
                {meter && sub && !sub.premium ? <Text variant="caption">{meter.reached ? tr("forms.limit.estimatesLeft", { left: 0 }) : tr("forms.addMeal.snapLeft", { left: meter.left })}</Text> : null}
              </Pressable>
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <Pressable accessibilityRole="button" onPress={() => reset("scan")} style={{ flex: 1, alignItems: "center", gap: 4, paddingVertical: 12, borderRadius: 12, backgroundColor: t.card, borderWidth: 1, borderColor: t.border }}>
                <Ionicons name="barcode-outline" size={24} color={t.primary as string} />
                <Text>{tr("forms.addMeal.scan")}</Text>
              </Pressable>

              <Pressable accessibilityRole="button" onPress={() => reset("describe")} style={{ flex: 1, alignItems: "center", gap: 4, paddingVertical: 12, borderRadius: 12, backgroundColor: t.card, borderWidth: 1, borderColor: t.border }}>
                <Ionicons name="sparkles-outline" size={24} color={t.primary as string} />
                <Text>{tr("forms.addMeal.describe")}{AI}</Text>
              </Pressable>
              </View>
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <Pressable accessibilityRole="button" onPress={() => reset("foods")} style={{ flex: 1, alignItems: "center", gap: 4, paddingVertical: 12, borderRadius: 12, backgroundColor: t.card, borderWidth: 1, borderColor: t.border }}>
                  <Ionicons name="bookmark-outline" size={24} color={t.primary as string} />
                  <Text>{tr("forms.addMeal.myFoods")}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={quickAdd} style={{ flex: 1, alignItems: "center", gap: 4, paddingVertical: 12, borderRadius: 12, backgroundColor: t.card, borderWidth: 1, borderColor: t.border }}>
                  <Ionicons name="flash-outline" size={24} color={t.primary as string} />
                  <Text>{tr("forms.addMeal.quickAdd")}</Text>
                </Pressable>
              </View>
              {yesterday.length ? (
                <Button title={tr("forms.addMeal.copyYesterday", { type: tr(`screens.mealType.${mealType}`).toLowerCase() })} variant="secondary" onPress={() => void copyYesterday()} loading={copying} />
              ) : null}
              {recent.length ? (
                <View style={{ gap: spacing.xs }}>
                  <Text variant="caption">{tr("forms.addMeal.recent")}</Text>
                  <Card>
                    {recent.map((f) => (
                      <Pressable key={`${f.name}|${f.calories}`} accessibilityRole="button" onPress={() => useRecent(f)} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.md, paddingVertical: 6 }}>
                        <Text style={{ flex: 1 }}>{f.name}</Text>
                        <Text variant="caption">{f.calories} {tr("screens.kcal")}</Text>
                      </Pressable>
                    ))}
                  </Card>
                </View>
              ) : null}
              <Pressable accessibilityRole="button" onPress={() => reset("manual")} style={{ alignItems: "center", paddingVertical: spacing.sm }}>
                <Text variant="caption">{tr("forms.addMeal.cantFind")}</Text>
              </Pressable>
            </>
          ) : found.length ? (
            <>
              <Text variant="caption">{tr("forms.addMeal.resultsCount", { n: found.length })}</Text>
              <Card>
                {found.map((p, k) => (
                  <Pressable key={`${p.name}|${k}`} accessibilityRole="button" accessibilityLabel={`${p.name}, ${Math.round(p.per100.kcal)} ${tr("screens.kcal")}`} onPress={() => choose(p)} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.md, paddingVertical: 8 }}>
                    {p.imageUrl ? (
                      <Image source={{ uri: p.imageUrl }} accessibilityIgnoresInvertColors style={{ width: 44, height: 44, borderRadius: 8, backgroundColor: t.border }} />
                    ) : (
                      <View style={{ width: 44, height: 44, borderRadius: 8, backgroundColor: t.tint, alignItems: "center", justifyContent: "center" }}>
                        <Ionicons name="nutrition-outline" size={22} color={t.muted as string} />
                      </View>
                    )}
                    <Text style={{ flex: 1 }}>{p.name}</Text>
                    <Text variant="caption">{Math.round(p.per100.kcal)} {tr("forms.addMeal.per100")}</Text>
                  </Pressable>
                ))}
              </Card>
              <Pressable accessibilityRole="button" onPress={() => { setText(query); reset("describe"); }} style={{ alignItems: "center", paddingVertical: spacing.sm }}>
                <Text variant="caption">{tr("forms.addMeal.estimateWithAi")}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text muted>{tr("forms.addMeal.noResults")}</Text>
              <Pressable accessibilityRole="button" onPress={() => { setText(query); reset("describe"); }} style={{ alignItems: "center", paddingVertical: spacing.sm }}>
                <Text variant="caption">{tr("forms.addMeal.estimateWithAi")}</Text>
              </Pressable>
            </>
          )}
        </>
      ) : null}

      {mode === "foods" ? (
        savedFoods.length ? (
          <Card>
            {savedFoods.map((f) => (
              <View key={f.id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, opacity: savedFoodDone(f, eatenOn) ? 0.5 : 1 }}>
                <Pressable accessibilityRole="button" onPress={() => useSaved(f)} style={{ flex: 1, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.md, paddingVertical: 6 }}>
                  <View style={{ flex: 1 }}>
                    <Text>{f.name}</Text>
                    {savedFoodNote(f, tr) ? <Text variant="caption">{savedFoodNote(f, tr)}</Text> : null}
                  </View>
                  <Text variant="caption">{f.calories} {tr("screens.kcal")}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={tr("forms.addMeal.deleteFood", { name: f.name })} hitSlop={8} onPress={() => deleteFood.mutate(f.id)}>
                  <Ionicons name="trash-outline" size={18} color={t.muted as string} />
                </Pressable>
              </View>
            ))}
          </Card>
        ) : (
          <Card><Text muted>{tr("forms.addMeal.noSavedFoods")}</Text></Card>
        )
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

      {(mode === "scan" || mode === "search") && product ? (
        <Card>
          <Text variant="caption">{tr(mode === "scan" ? "forms.addMeal.scanned" : "forms.addMeal.picked", { kcal: Math.round(product.per100.kcal) })}</Text>
          <TextField label={tr("forms.addMeal.amountGrams")} value={grams} onChangeText={(v) => applyGrams(product, v)} keyboardType="decimal-pad" hint={product.servingG ? tr("forms.addMeal.servingHint", { g: product.servingG }) : undefined} />
          <Button title={tr(mode === "scan" ? "forms.addMeal.scanAnother" : "forms.addMeal.backToResults")} variant="secondary" onPress={() => (mode === "scan" ? reset("scan") : setProduct(null))} />
        </Card>
      ) : null}

      {mode !== "manual" && mode !== "scan" && mode !== "search" && !result ? (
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
      {limitCard && (mode === "photo" || mode === "describe") ? <LimitCard kind="estimate" upgrade={limitCard.upgrade} retryAfter={limitCard.retryAfter} premiumLimit={sub?.premium_limits.estimates_per_day} /> : null}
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
          {!prefilled && !savedFoodId && name.trim() && parseNumber(calories) !== undefined ? (
            savedNow ? <Text variant="caption">{tr("forms.addMeal.savedToMyFoods")}</Text> : <Button title={tr("forms.addMeal.saveToMyFoods")} variant="secondary" onPress={saveToMyFoods} loading={saveFood.isPending} />
          ) : null}
          <ButtonRow>
            {result ? <Button title={tr("forms.tryAgain")} variant="secondary" onPress={() => { setResult(null); setError(null); }} /> : <View />}
            <Button title={tr("forms.addMeal.saveMeal")} onPress={save} loading={create.isPending} disabled={!name.trim() || parseNumber(calories) === undefined} />
          </ButtonRow>
        </>
      ) : null}
    </Screen>
  );
}
