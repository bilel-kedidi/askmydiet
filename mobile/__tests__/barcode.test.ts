import { parseProduct, scaleProduct } from "@/lib/barcode";

const hit = (product: object) => ({ status: 1, product });

describe("parseProduct", () => {
  it("reads name, brand, per-100 g values and the serving size", () => {
    const p = parseProduct(hit({ product_name: "Granola", brands: "Acme, Other", serving_quantity: "40", nutriments: { "energy-kcal_100g": 450, proteins_100g: 9, carbohydrates_100g: 60, fat_100g: 18 } }));
    expect(p).toEqual({ name: "Granola (Acme)", per100: { kcal: 450, protein_g: 9, carbs_g: 60, fat_g: 18 }, servingG: 40 });
  });

  it("falls back to kJ when kcal is missing", () => {
    expect(parseProduct(hit({ product_name: "Juice", nutriments: { "energy-kj_100g": 184 } }))?.per100.kcal).toBeCloseTo(44, 0);
  });

  it("returns null for unknown products and products without calories or a name", () => {
    expect(parseProduct({ status: 0 })).toBeNull();
    expect(parseProduct(hit({ product_name: "X", nutriments: {} }))).toBeNull();
    expect(parseProduct(hit({ nutriments: { "energy-kcal_100g": 100 } }))).toBeNull();
  });
});

describe("scaleProduct", () => {
  it("scales per-100 g values to the amount eaten", () => {
    const p = { name: "x", servingG: null, per100: { kcal: 450, protein_g: 9, carbs_g: null, fat_g: 18 } };
    expect(scaleProduct(p, 40)).toEqual({ calories: 180, protein_g: 3.6, carbs_g: null, fat_g: 7.2 });
  });
});
