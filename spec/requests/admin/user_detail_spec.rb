require "rails_helper"

RSpec.describe "Admin user detail", type: :request do
  let(:admin) { create(:user, admin: true, password: "password123") }
  let!(:member) { create(:user, email: "member@example.com") }

  before { post "/admin/login", params: { email: admin.email, password: "password123" } }

  it "shows calories per day and the history" do
    create(:meal_log, user: member, name: "Chicken salad", calories: 550, eaten_on: Date.current)
    create(:meal_log, user: member, name: "Oat bowl", calories: 300, eaten_on: Date.current)
    create(:weigh_in, user: member, weight_kg: 81.2, measured_on: Date.current)
    create(:workout_log, user: member, workout_type: "run", performed_on: Date.current)

    get "/admin/users/#{member.id}"
    expect(response).to have_http_status(:ok)
    expect(response.body).to include("Calories per day", Date.current.to_s, "850", "Chicken salad", "81.2 kg", "run", "/admin/users/#{member.id}/chat")
  end

  it "reads the coach conversation, escaping the content" do
    convo = member.conversations.create!(title: "Dinner ideas")
    convo.messages.create!(role: "user", content: "What can I eat tonight? <script>alert(1)</script>")
    convo.messages.create!(role: "assistant", content: "Try a grilled fish salad.")

    get "/admin/users/#{member.id}/chat"
    expect(response).to have_http_status(:ok)
    expect(response.body).to include("Dinner ideas", "Try a grilled fish salad.", "&lt;script&gt;")
    expect(response.body).not_to include("<script>alert(1)</script>")
  end

  it "handles a user who never chatted or logged anything" do
    get "/admin/users/#{member.id}"
    expect(response.body).to include("No meals logged in the last 30 days.")
    get "/admin/users/#{member.id}/chat"
    expect(response.body).to include("never talked to the coach")
  end

  it "keeps the chat behind the admin login" do
    delete "/admin/logout"
    get "/admin/users/#{member.id}/chat"
    expect(response).to redirect_to("/admin/login")
  end
end
