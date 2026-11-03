require "rails_helper"

RSpec.describe "Recipes", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }
  let!(:recipe) { user.recipes.create!(title: "Wraps", servings: 4, calories_per_serving: 140, ingredients: [ "2 eggs" ], steps: [ "Mix" ]) }

  it "lists only your recipes, newest first" do
    create(:user).recipes.create!(title: "Other", ingredients: [ "x" ], steps: [ "y" ])
    newer = user.recipes.create!(title: "Soup", ingredients: [ "x" ], steps: [ "y" ], created_at: 1.hour.from_now)

    get "/api/v1/recipes", headers: headers
    expect(json["data"].map { |r| r["id"] }).to eq([ newer.id, recipe.id ])
    expect(json["data"].last).to include("title" => "Wraps", "ingredients" => [ "2 eggs" ], "calories_per_serving" => 140)
  end

  it "deletes a recipe, but not someone else's" do
    delete "/api/v1/recipes/#{recipe.id}", headers: headers
    expect(response).to have_http_status(:no_content)

    other = create(:user).recipes.create!(title: "Other", ingredients: [ "x" ], steps: [ "y" ])
    delete "/api/v1/recipes/#{other.id}", headers: headers
    expect(response).to have_http_status(:not_found)
  end

  it "survives clearing the chat history" do
    message = Conversation.current_for(user).messages.create!(role: "assistant", content: "Here you go")
    recipe.update!(message: message)

    delete "/api/v1/coach/conversation", headers: headers
    expect(recipe.reload.message).to be_nil
  end

  it "comes with the chat message that showed it" do
    message = Conversation.current_for(user).messages.create!(role: "assistant", content: "Here you go")
    recipe.update!(message: message)

    get "/api/v1/coach/conversation", headers: headers
    expect(json["data"].last["recipes"].first).to include("id" => recipe.id, "title" => "Wraps")
  end
end
