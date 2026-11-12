require "rails_helper"

RSpec.describe RecipeCatalog do
  let(:user) { create(:user, locale: "fr") }
  let(:prefs) { { country: "TN", diet: "halal", allergens: [ "peanuts" ], excluded_foods: [ "cilantro" ], equipment: [ "stove" ], max_minutes: 30, budget: "low", household: 2 } }

  before { user.profile.update!(recipe_preferences: RecipePreferences.parse(prefs).to_h) }

  def ing(name, en = name, kcal = 200, protein = 10, carbs = 5) = { name: name, name_en: en, amount: "100 g", grams: 100, calories: kcal, protein_g: protein, carbs_g: carbs }
  def recipe(title, ingredients, **o) = { title: title, emoji: "🍲", meal_type: "dinner", minutes: 25, servings: 2, ingredients: ingredients, steps: [ "Cuire." ] }.merge(o)
  def llm(*recipes) = FakeLlm.new([ FakeLlm.text({ recipes: recipes }.to_json) ])

  it "saves recipes with calories and protein summed from the ingredients, per serving" do
    fake = llm(recipe("Couscous aux légumes", [ ing("Couscous", "couscous", 360, 12), ing("Carottes", "carrot", 40, 1), ing("Pois chiches", "chickpeas", 200, 11) ]))
    result = described_class.new(user, llm: fake).call

    r = result.recipes.first
    expect(r).to have_attributes(source: "catalog", title: "Couscous aux légumes", servings: 2, calories_per_serving: 300, protein_g_per_serving: 12, minutes: 25, meal_type: "dinner")
    expect(r.ingredients).to eq([ "100 g Couscous", "100 g Carottes", "100 g Pois chiches" ])
    expect(CoachUsage.last).to have_attributes(purpose: "recipe_catalog", user_id: user.id)
    call = fake.calls.first
    expect(call[:messages].first[:content]).to include("French", "<profile>")
  end

  it "asks for every meal type by default, and for one type (forced onto each recipe) when given" do
    fake = llm(recipe("Soupe", [ ing("Lentilles", "lentils", 300, 20) ], meal_type: "dinner"))
    described_class.new(user, llm: fake).call
    expect(fake.calls.first[:messages].first[:content]).to include("EACH meal type", "breakfast, lunch, dinner and snack")

    user.profile.update!(recipe_preferences: user.profile.recipe_preferences) # keep prefs; allow a second batch
    CoachUsage.where(user: user).delete_all
    fake = llm(recipe("Omelette", [ ing("Oeufs", "eggs", 220, 19) ], meal_type: "dinner")) # model says dinner, we asked for breakfast
    result = described_class.new(user, llm: fake).call(meal_type: "breakfast")
    expect(fake.calls.first[:messages].first[:content]).to include("breakfast recipes")
    expect(result.recipes.first.meal_type).to eq("breakfast")
  end

  it "drops, in code, recipes with an allergen, a forbidden diet food or an excluded food, whatever language the model used" do
    fake = llm(
      recipe("Satay", [ ing("Cacahuètes", "peanut butter") ]),
      recipe("Jambon", [ ing("Jambon", "ham") ]),
      recipe("Salade", [ ing("Coriandre", "fresh cilantro") ]),
      recipe("Soupe", [ ing("Lentilles", "lentils", 300, 20) ])
    )
    result = described_class.new(user, llm: fake).call

    expect(result.recipes.map(&:title)).to eq([ "Soupe" ])
    expect(result.dropped).to eq(3)
  end

  it "matches the start of a word (so plurals count) but not the middle" do
    expect(described_class.violates?([ { "name" => "Rice", "name_en" => "rice" } ], RecipePreferences.parse(prefs.merge(excluded_foods: [ "ice" ])))).to be false
    expect(described_class.violates?([ { "name" => "Butter", "name_en" => "butter" } ], RecipePreferences.parse(prefs.merge(allergens: [ "milk" ])))).to be true
  end

  describe "food styles" do
    def with_styles(*styles) = user.profile.update!(recipe_preferences: RecipePreferences.parse(prefs.merge(diet: "none", allergens: [], excluded_foods: [], styles: styles)).to_h)

    it "drops gluten and grain ingredients for gluten free and keto, and red meat for eco" do
      with_styles("gluten_free", "keto", "eco")
      result = described_class.new(user, llm: llm(
        recipe("Pâtes", [ ing("Pâtes", "pasta") ]), recipe("Bœuf", [ ing("Bœuf", "beef") ]),
        recipe("Poulet", [ ing("Poulet", "chicken", 300, 40, 2) ])
      )).call
      expect(result.recipes.map(&:title)).to eq([ "Poulet" ])
    end

    it "enforces protein and carbohydrate limits per serving on the computed numbers" do
      with_styles("high_protein", "keto")
      result = described_class.new(user, llm: llm(
        recipe("Peu de protéines", [ ing("Salade", "salad", 100, 10, 2) ], servings: 1),
        recipe("Trop de glucides", [ ing("Poulet", "chicken", 300, 60, 40) ], servings: 1),
        recipe("Bon", [ ing("Poulet", "chicken", 300, 60, 4) ], servings: 1)
      )).call
      expect(result.recipes.map(&:title)).to eq([ "Bon" ])
    end
  end

  it "needs preferences first" do
    other = create(:user)
    expect { described_class.new(other, llm: llm).call }.to raise_error(described_class::Unavailable, "no preferences")
  end

  it "limits free users to one batch a day and says an upgrade lifts it" do
    described_class.new(user, llm: llm(recipe("Soupe", [ ing("Lentilles") ]))).call
    expect { described_class.new(user, llm: llm).call }.to raise_error(Coach::RateLimited) { |e| expect(e).to have_attributes(reason: "daily_recipe_catalog", upgrade: true) }
  end

  it "reports an unreadable answer" do
    expect { described_class.new(user, llm: FakeLlm.new([ FakeLlm.text("not json") ])).call }.to raise_error(described_class::Unavailable, "unreadable answer")
  end
end
