require "rails_helper"

# Wellbeing mode guards against real harm: the plan can stay the same or get gentler, never stricter.
RSpec.describe "Wellbeing mode limits", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }

  def update(**attrs) = patch("/api/v1/profile", headers: headers, as: :json, params: { profile: attrs })

  before do
    user.profile.update!(goal_type: "lose", start_weight_kg: 90, target_weight_kg: 80, daily_calorie_target: 1800, target_date: user.today + 120)
    user.enter_coach_safety_mode!
  end

  it "refuses a stricter plan" do
    [ { daily_calorie_target: 1500 }, { target_weight_kg: 75 }, { target_date: (user.today + 60).iso8601 } ].each do |change|
      update(**change)
      expect(response).to have_http_status(:forbidden), change.inspect
      expect(json["error"]["code"]).to eq("wellbeing_paused")
    end
    expect(user.profile.reload).to have_attributes(daily_calorie_target: 1800, target_weight_kg: 80)
  end

  it "refuses switching to a weight-loss goal" do
    user.profile.update_columns(goal_type: "maintain", target_weight_kg: 90)
    update(goal_type: "lose", target_weight_kg: 85)
    expect(response).to have_http_status(:forbidden)
  end

  it "allows a gentler plan and unrelated changes" do
    update(daily_calorie_target: 2000, target_weight_kg: 82, daily_water_target_ml: 2500)
    expect(response).to have_http_status(:ok)
    update(goal_type: "maintain", target_weight_kg: 90)
    expect(response).to have_http_status(:ok)
  end

  it "refuses a coach suggestion that lowers calories, made before wellbeing mode" do
    proposal = user.plan_change_proposals.create!(summary: "Lower target", payload: [ { action: "set_calorie_target", calories: 1500 } ])
    post "/api/v1/coach/proposals/#{proposal.id}/accept", headers: headers
    expect(response).to have_http_status(:forbidden)
    expect(user.profile.reload.daily_calorie_target).to eq(1800)
  end

  it "keeps the calorie floor without wellbeing mode too" do
    user.update_column(:coach_safety_until, nil)
    update(daily_calorie_target: 0)
    expect(response).to have_http_status(:unprocessable_content)
  end
end
