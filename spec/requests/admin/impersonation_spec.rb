require "rails_helper"

RSpec.describe "Admin opening the nutritionist area as a nutritionist", type: :request do
  include ActiveSupport::Testing::TimeHelpers

  let(:admin) { create(:user, admin: true, email: "boss@example.com", password: "password123") }
  let(:nutritionist) { create(:nutritionist, name: "Dr Nina Martin") }
  let!(:client) { create(:user, name: "Alex Client") }

  before { CoachLink.create!(user: client, nutritionist: nutritionist) }

  def admin_sign_in = post("/admin/login", params: { email: admin.email, password: "password123" })

  it "lets an admin see the pro area as that nutritionist, with a banner" do
    admin_sign_in
    post "/admin/nutritionists/#{nutritionist.id}/impersonate"
    expect(response).to redirect_to("/pro")
    get "/pro"
    expect(response).to have_http_status(:ok)
    expect(response.body).to include("Alex Client", "Viewing as", "Dr Nina Martin", "boss@example.com", "Back to admin")
    get "/pro/clients/#{client.id}"
    expect(response).to have_http_status(:ok)
  end

  it "returns to the back office without signing the admin out" do
    admin_sign_in
    post "/admin/nutritionists/#{nutritionist.id}/impersonate"
    delete "/pro/impersonation"
    expect(response).to redirect_to("/admin/nutritionists/#{nutritionist.id}")
    get "/pro"
    expect(response).to redirect_to("/pro/login")
    get "/admin/users"
    expect(response).to have_http_status(:ok)
  end

  it "keeps the admin signed in when they sign out of the pro view" do
    admin_sign_in
    post "/admin/nutritionists/#{nutritionist.id}/impersonate"
    delete "/pro/logout"
    expect(response).to redirect_to("/admin")
    get "/admin/users"
    expect(response).to have_http_status(:ok)
  end

  it "is refused to anyone who is not a signed-in admin" do
    post "/admin/nutritionists/#{nutritionist.id}/impersonate"
    expect(response).to redirect_to("/admin/login")
    get "/pro"
    expect(response).to redirect_to("/pro/login")

    member = create(:user, password: "password123")
    post "/admin/login", params: { email: member.email, password: "password123" }
    post "/admin/nutritionists/#{nutritionist.id}/impersonate"
    get "/pro"
    expect(response).to redirect_to("/pro/login")
  end

  it "ends the impersonated view when the admin's own session expires" do
    admin_sign_in
    post "/admin/nutritionists/#{nutritionist.id}/impersonate"
    travel_to(9.hours.from_now) do
      get "/pro"
      expect(response).to redirect_to("/pro/login")
    end
  end

  it "does not show the banner to a nutritionist who signed in normally" do
    post "/pro/login", params: { email: nutritionist.email, password: "password1234" }
    get "/pro"
    expect(response.body).not_to include("Viewing as")
  end
end
