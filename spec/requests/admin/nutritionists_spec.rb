require "rails_helper"

RSpec.describe "Admin nutritionists and billing", type: :request do
  include ActiveSupport::Testing::TimeHelpers

  let(:admin) { create(:user, admin: true, password: "password123") }
  let(:nutritionist) { create(:nutritionist, name: "Dr Nina Martin", client_fee_cents: 2000) }
  let!(:client) { create(:user, email: "alex@example.com", name: "Alex") }

  before { post "/admin/login", params: { email: admin.email, password: "password123" } }

  it "creates a nutritionist and shows a generated password once" do
    expect {
      post "/admin/nutritionists", params: { nutritionist: { name: "Dr Lee", email: "lee@example.com", password: "", plan: "pro", client_fee: "25.50" } }
    }.to change(Nutritionist, :count).by(1)
    created = Nutritionist.find_by!(email: "lee@example.com")
    expect(created.client_fee_cents).to eq(2550)
    expect(flash[:notice]).to include("Temporary password")
    expect(created.authenticate(flash[:notice][/shown once\): (\S+)/, 1])).to be_truthy
  end

  it "rejects an invalid nutritionist" do
    post "/admin/nutritionists", params: { nutritionist: { name: "", email: "nope", plan: "pro" } }
    expect(response).to have_http_status(:unprocessable_entity)
  end

  it "edits the plan and fee" do
    patch "/admin/nutritionists/#{nutritionist.id}", params: { nutritionist: { plan: "studio", client_fee: "12" } }
    expect(nutritionist.reload).to have_attributes(plan: "studio", client_fee_cents: 1200)
  end

  describe "relationship history" do
    it "keeps the engagement when the nutritionist removes the client" do
      link = CoachLink.create!(user: client, nutritionist: nutritionist)
      expect(nutritionist.coach_engagements.ongoing.count).to eq(1)
      link.ended_by = "nutritionist"
      link.destroy!
      e = nutritionist.coach_engagements.sole
      expect(e).to have_attributes(ended_by: "nutritionist", user_id: client.id, user_email: "alex@example.com")
      expect(e.ended_at).to be_present
    end

    it "keeps it, anonymised by snapshot, when the account is deleted" do
      CoachLink.create!(user: client, nutritionist: nutritionist)
      client.destroy!
      e = nutritionist.coach_engagements.sole
      expect(e).to have_attributes(user_id: nil, user_email: "alex@example.com", ended_by: "account_deleted")
    end

    it "records a switch to another nutritionist" do
      other = create(:nutritionist)
      CoachLink.create!(user: client, nutritionist: nutritionist)
      other.issue_invite!.redeem!(client)
      expect(nutritionist.coach_engagements.sole.ended_by).to eq("switched")
      expect(other.coach_engagements.ongoing.count).to eq(1)
    end

    it "is backed by the pro unlink button" do
      CoachLink.create!(user: client, nutritionist: nutritionist)
      delete "/admin/logout"
      post "/pro/login", params: { email: nutritionist.email, password: "password1234" }
      delete "/pro/clients/#{client.id}"
      expect(nutritionist.coach_engagements.sole.ended_by).to eq("nutritionist")
    end
  end

  describe CoachBilling do
    let(:month) { Date.new(2026, 10, 1) }

    def engage(user_email:, from:, to: nil, user: nil)
      nutritionist.coach_engagements.create!(user: user, user_email: user_email, started_at: from, ended_at: to, ended_by: (to && "nutritionist"))
    end

    it "bills clients linked at any point in the month, once each, including removed and deleted ones" do
      engage(user: client, user_email: client.email, from: Time.utc(2026, 9, 20), to: Time.utc(2026, 10, 10)) # removed mid-month
      engage(user: client, user_email: client.email, from: Time.utc(2026, 10, 20))                          # rejoined: same client
      engage(user_email: "gone@example.com", from: Time.utc(2026, 10, 3), to: Time.utc(2026, 10, 4))        # account deleted
      engage(user_email: "early@example.com", from: Time.utc(2026, 8, 1), to: Time.utc(2026, 9, 30))        # before the month
      engage(user_email: "late@example.com", from: Time.utc(2026, 11, 1))                                    # after the month
      client.coach_usages.create!(purpose: "chat", model: "claude-haiku-5-5", cost_micros: 500_000, created_at: Time.utc(2026, 10, 5))
      client.coach_usages.create!(purpose: "chat", model: "claude-haiku-5-5", cost_micros: 900_000, created_at: Time.utc(2026, 11, 5))

      billing = CoachBilling.new(nutritionist, month)
      expect(billing.clients).to eq(2)
      expect(billing.total).to eq(40.0)
      expect(billing.lines.map(&:email)).to eq(%w[alex@example.com gone@example.com])
      alex = billing.lines.first
      expect(alex.days).to eq(10 + 12) # Oct 1-10, then Oct 20-31
      expect(alex.ai_cost_usd).to eq(0.5)
      expect(billing.to_csv).to include("alex@example.com").and include("Total,2 clients")
    end

    it "is shown on the admin pages, with a CSV for the invoice" do
      engage(user: client, user_email: client.email, from: Time.utc(2026, 10, 2), to: Time.utc(2026, 10, 9))
      get "/admin/nutritionists", params: { month: "2026-10" }
      expect(response.body).to include("Dr Nina Martin").and include("$20.00")
      get "/admin/nutritionists/#{nutritionist.id}", params: { month: "2026-10" }
      expect(response.body).to include("alex@example.com").and include("Relationship history")
      get "/admin/nutritionists/#{nutritionist.id}.csv", params: { month: "2026-10" }
      expect(response.media_type).to eq("text/csv")
      expect(response.body).to include("alex@example.com")
    end

    it "falls back to the current month on a bad month param" do
      get "/admin/nutritionists", params: { month: "garbage" }
      expect(response).to have_http_status(:ok)
    end
  end

  it "shows a user's monthly coach cost and nutritionist history" do
    CoachLink.create!(user: client, nutritionist: nutritionist)
    client.coach_usages.create!(purpose: "chat", model: "claude-haiku-5-5", cost_micros: 250_000)
    get "/admin/users/#{client.id}"
    expect(response.body).to include("Coach cost by month").and include("$0.2500").and include("Dr Nina Martin")
    get "/admin/users"
    expect(response.body).to include("$0.2500")
  end

  it "is closed to non-admins" do
    delete "/admin/logout"
    get "/admin/nutritionists"
    expect(response).to redirect_to("/admin/login")
  end
end
