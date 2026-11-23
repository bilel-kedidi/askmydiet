require "rails_helper"

RSpec.describe "Nutritionist area", type: :request do
  include ActiveSupport::Testing::TimeHelpers

  let(:nutritionist) { create(:nutritionist, password: "password1234") }
  let!(:client) { create(:user, name: "Alex Client", email: "alex@example.com") }
  let!(:stranger) { create(:user, name: "Not Mine", email: "stranger@example.com") }

  before do
    CoachLink.create!(user: client, nutritionist: nutritionist)
    client.profile.update!(sex: "female", height_cm: 168, birth_date: 35.years.ago.to_date, start_weight_kg: 80, target_weight_kg: 70)
    create(:meal_log, user: client, eaten_on: client.today, calories: 1500, name: "Lentil soup")
    create(:weigh_in, user: client, measured_on: client.today, weight_kg: 79.2)
    create(:meal_log, user: stranger, name: "Secret cake")
  end

  def sign_in(password: "password1234")
    post "/pro/login", params: { email: nutritionist.email, password: password }
  end

  it "redirects visitors, refuses a wrong password and does not accept the mobile token" do
    get "/pro"
    expect(response).to redirect_to("/pro/login")
    sign_in(password: "wrong-password")
    expect(response).to have_http_status(:unprocessable_entity)
    get "/pro", headers: auth_headers(client)
    expect(response).to redirect_to("/pro/login")
  end

  it "does not let an ordinary user or admin session in" do
    post "/pro/login", params: { email: client.email, password: "password123" }
    expect(response).to have_http_status(:unprocessable_entity)
  end

  describe "signed in" do
    before { sign_in }

    it "lists only linked clients" do
      get "/pro"
      expect(response.body).to include("Alex Client")
      expect(response.body).not_to include("Not Mine")
    end

    it "puts clients that need attention at the top" do
      client.coach_link.update!(created_at: 10.days.ago)
      create(:meal_log, user: stranger_client = create(:user, name: "Quiet Quentin"), eaten_on: Date.current - 6)
      CoachLink.create!(user: stranger_client, nutritionist: nutritionist, created_at: 10.days.ago)

      get "/pro"
      expect(response.body).to include("Needs attention").and include("Quiet Quentin")
      expect(response.body.scan("Needs attention").size).to eq(1)
    end

    it "creates an invitation and shows its QR code" do
      expect { post "/pro/invites", params: { label: "Sam" } }.to change(CoachInvite, :count).by(1)
      follow_redirect!
      expect(response.body).to include("<svg").and include("Sam")
    end

    it "refuses invitations once every place is taken" do
      Nutritionist::PLANS["starter"].pred.times { CoachLink.create!(user: create(:user), nutritionist: nutritionist) }
      expect { post "/pro/invites" }.not_to change(CoachInvite, :count)
      expect(flash[:alert]).to include("places")
    end

    it "shows a client's days, weights and balance" do
      get "/pro/clients/#{client.id}"
      expect(response).to have_http_status(:ok)
      expect(response.body).to include("Eaten vs burned").and include("79.2")
      get "/pro/clients/#{client.id}/days/#{client.today}"
      expect(response.body).to include("Lentil soup")
    end

    it "charts a client's workouts and never exposes the coach chat" do
      create(:workout_log, user: client, workout_type: "cycling", duration_min: 45, calories_burned: 320, performed_on: client.today)
      convo = client.conversations.create!(title: "Private talk")
      convo.messages.create!(role: "user", content: "my secret worry")

      get "/pro/clients/#{client.id}"
      expect(response.body).to include("Workouts").and include("cycling").and include("45 min").and include("<svg")
      expect(response.body).not_to include("Private talk")
      expect(response.body).not_to include("my secret worry")
      get "/pro/clients/#{client.id}/chat"
      expect(response).to have_http_status(:not_found)
    end

    describe "assigning the Premium end date" do
      let(:link) { client.coach_link }

      it "extends from now when open-ended, then from the current end date" do
        freeze_time = Time.zone.local(2026, 11, 23, 12)
        travel_to(freeze_time) do
          patch "/pro/clients/#{client.id}/plan", params: { months: 3 }
          expect(link.reload.expires_at).to be_within(1.second).of(freeze_time + 3.months)
          patch "/pro/clients/#{client.id}/plan", params: { months: 1 }
          expect(link.reload.expires_at).to be_within(1.second).of(freeze_time + 4.months)
        end
      end

      it "sets a specific date, and refuses a past one" do
        patch "/pro/clients/#{client.id}/plan", params: { expires_on: (client.today + 20).iso8601 }
        expect(link.reload.expires_at.in_time_zone(client.time_zone).to_date).to eq(client.today + 20)
        patch "/pro/clients/#{client.id}/plan", params: { expires_on: (client.today - 1).iso8601 }
        expect(flash[:alert]).to include("future")
        patch "/pro/clients/#{client.id}/plan", params: { expires_on: "nope" }
        expect(flash[:alert]).to include("Invalid")
      end

      it "makes it open-ended again" do
        link.update!(expires_at: 5.days.from_now)
        patch "/pro/clients/#{client.id}/plan", params: { clear: 1 }
        expect(link.reload.expires_at).to be_nil
      end

      it "ends the client's Premium when the date passes, and flags the client" do
        link.update!(expires_at: 2.days.from_now)
        expect(client.reload.premium?).to be(true)
        travel_to(3.days.from_now) do
          expect(client.reload.premium?).to be(false)
          expect(client.sponsor_expired?).to be(true)
          sign_in # the web session itself lapses after a few hours
          get "/pro"
          expect(response.body).to include("Needs attention").and include("Premium ended on").and include("expired")
          get "/pro/clients/#{client.id}"
          expect(response.body).to include("Premium ended on")
        end
      end

      it "cannot touch a user who is not linked" do
        patch "/pro/clients/#{stranger.id}/plan", params: { months: 1 }
        expect(response).to have_http_status(:not_found)
      end
    end

    it "404s on a user who is not linked" do
      get "/pro/clients/#{stranger.id}"
      expect(response).to have_http_status(:not_found)
      get "/pro/clients/#{stranger.id}/days/#{Date.current}"
      expect(response).to have_http_status(:not_found)
    end

    it "unlinks a client" do
      delete "/pro/clients/#{client.id}"
      expect(client.reload.coach_link).to be_nil
    end
  end
end
