// Packaged-food lookup through Open Food Facts (open database, no key). The barcode goes straight from the phone to
// openfoodfacts.org; nothing about the user is sent, and our server never sees it.
const ENDPOINT = "https://world.openfoodfacts.org/api/v2/product";
const FIELDS = "product_name,brands,nutriments,serving_quantity";

export type Product = {
  name: string;
  /** Per 100 g (or 100 ml). */
  per100: { kcal: number; protein_g: number | null; carbs_g: number | null; fat_g: number | null };
  /** Grams in one labelled serving, when the label says. */
  servingG: number | null;
};

type Nutriments = Record<string, unknown>;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

/** Turns an Open Food Facts response into a Product, or null when the product is unknown or has no calories. */
export function parseProduct(json: unknown): Product | null {
  const p = (json as { status?: number; product?: { product_name?: string; brands?: string; nutriments?: Nutriments; serving_quantity?: unknown } } | null);
  if (!p || p.status !== 1 || !p.product) return null;
  const n = p.product.nutriments ?? {};
  let kcal = num(n["energy-kcal_100g"]);
  if (kcal === null) {
    const kj = num(n["energy-kj_100g"]);
    kcal = kj === null ? null : kj / 4.184;
  }
  const name = (p.product.product_name ?? "").trim();
  if (kcal === null || !name) return null;
  const brand = (p.product.brands ?? "").split(",")[0].trim();
  const serving = num(p.product.serving_quantity);
  return {
    name: brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${name} (${brand})` : name,
    per100: { kcal, protein_g: num(n["proteins_100g"]), carbs_g: num(n["carbohydrates_100g"]), fat_g: num(n["fat_100g"]) },
    servingG: serving !== null && serving > 0 ? serving : null,
  };
}

const round = (v: number, digits = 0) => Math.round(v * 10 ** digits) / 10 ** digits;

/** Calories and macros for `grams` of a product. */
export function scaleProduct(p: Product, grams: number) {
  const k = grams / 100;
  const part = (v: number | null) => (v === null ? null : round(v * k, 1));
  return { calories: Math.round(p.per100.kcal * k), protein_g: part(p.per100.protein_g), carbs_g: part(p.per100.carbs_g), fat_g: part(p.per100.fat_g) };
}

export class ProductNotFound extends Error {}

export async function lookupBarcode(code: string, signal?: AbortSignal): Promise<Product> {
  const res = await fetch(`${ENDPOINT}/${encodeURIComponent(code)}.json?fields=${FIELDS}`, { signal, headers: { Accept: "application/json", "User-Agent": "CoachDiet/1.0 (https://coach.rendevum.com)" } });
  if (res.status === 404) throw new ProductNotFound();
  if (!res.ok) throw new Error(`lookup failed (${res.status})`);
  const product = parseProduct(await res.json());
  if (!product) throw new ProductNotFound();
  return product;
}
