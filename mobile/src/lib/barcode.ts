// Packaged-food lookup through Open Food Facts (open database, no key). The barcode goes straight from the phone to
// openfoodfacts.org; nothing about the user is sent, and our server never sees it.
const ENDPOINT = "https://world.openfoodfacts.org/api/v2/product";
const FIELDS = "product_name,brands,nutriments,serving_quantity,image_small_url,image_front_small_url";

export type Product = {
  name: string;
  /** Per 100 g (or 100 ml). */
  per100: { kcal: number; protein_g: number | null; carbs_g: number | null; fat_g: number | null };
  /** Grams in one labelled serving, when the label says. */
  servingG: number | null;
  /** Small product photo, when the database has one. */
  imageUrl?: string;
};

type Nutriments = Record<string, unknown>;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

type RawProduct = { product_name?: string; brands?: string | string[]; nutriments?: Nutriments; serving_quantity?: unknown; image_small_url?: unknown; image_front_small_url?: unknown };

/** Turns one Open Food Facts product into a Product, or null when it has no name or no calories. */
function toProduct(raw: RawProduct): Product | null {
  const n = raw.nutriments ?? {};
  let kcal = num(n["energy-kcal_100g"]);
  if (kcal === null) {
    const kj = num(n["energy-kj_100g"]);
    kcal = kj === null ? null : kj / 4.184;
  }
  const name = (raw.product_name ?? "").trim();
  if (kcal === null || !name) return null;
  const brand = (Array.isArray(raw.brands) ? (raw.brands[0] ?? "") : (raw.brands ?? "").split(",")[0]).trim();
  const serving = num(raw.serving_quantity);
  const img = [raw.image_front_small_url, raw.image_small_url].find((u): u is string => typeof u === "string" && /^https?:\/\//.test(u));
  return {
    name: brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${name} (${brand})` : name,
    per100: { kcal, protein_g: num(n["proteins_100g"]), carbs_g: num(n["carbohydrates_100g"]), fat_g: num(n["fat_100g"]) },
    servingG: serving !== null && serving > 0 ? serving : null,
    ...(img ? { imageUrl: img } : {}),
  };
}

/** Turns an Open Food Facts barcode response into a Product, or null when the product is unknown or has no calories. */
export function parseProduct(json: unknown): Product | null {
  const p = json as { status?: number; product?: RawProduct } | null;
  return !p || p.status !== 1 || !p.product ? null : toProduct(p.product);
}

/** Turns an Open Food Facts search-a-licious response into Products, dropping entries without a name or calories and repeats. */
export function parseSearch(json: unknown): Product[] {
  const list = (json as { hits?: RawProduct[] } | null)?.hits;
  const seen = new Set<string>();
  return (Array.isArray(list) ? list : []).flatMap((raw) => {
    const p = raw && typeof raw === "object" ? toProduct(raw) : null;
    const key = p ? `${p.name.toLowerCase()}|${Math.round(p.per100.kcal)}` : "";
    if (!p || seen.has(key)) return [];
    seen.add(key);
    return [p];
  });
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
  const res = await fetch(`${ENDPOINT}/${encodeURIComponent(code)}.json?fields=${FIELDS}`, { signal, headers: { Accept: "application/json", "User-Agent": "AskMyDiet/1.0 (https://askmydiet.com)" } });
  if (res.status === 404) throw new ProductNotFound();
  if (!res.ok) throw new Error(`lookup failed (${res.status})`);
  const product = parseProduct(await res.json());
  if (!product) throw new ProductNotFound();
  return product;
}

const SEARCH = "https://search.openfoodfacts.org/search";

/** Looks foods up by name. Same open database as the barcode scan, so it costs nothing and needs no AI. */
export async function searchProducts(query: string, signal?: AbortSignal): Promise<Product[]> {
  const q = new URLSearchParams({ q: query.trim(), page_size: "20", fields: FIELDS });
  const res = await fetch(`${SEARCH}?${q}`, { signal, headers: { Accept: "application/json", "User-Agent": "AskMyDiet/1.0 (https://askmydiet.com)" } });
  if (!res.ok) throw new Error(`search failed (${res.status})`);
  return parseSearch(await res.json());
}
