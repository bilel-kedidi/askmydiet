require "rails_helper"

RSpec.describe "Admin promos", type: :request do
  let(:admin) { create(:user, admin: true, password: "password123") }
  let!(:promo) { Promo.create!(name: "Black Friday", title: "50% off", starts_at: 1.day.ago, ends_at: 2.days.from_now) }

  before { post "/admin/login", params: { email: admin.email, password: "password123" } }

  it "lists promos with the create link" do
    get "/admin/promos"
    expect(response).to have_http_status(:ok)
    expect(response.body).to include("Black Friday", "/admin/promos/new")
  end

  it "renders the new and edit forms" do
    get "/admin/promos/new"
    expect(response).to have_http_status(:ok)
    get "/admin/promos/#{promo.id}/edit"
    expect(response).to have_http_status(:ok)
  end

  it "creates, updates and deletes a promo" do
    expect { post "/admin/promos", params: { promo: { name: "NY", title: "New Year", starts_at: 1.hour.from_now, ends_at: 2.days.from_now } } }.to change(Promo, :count).by(1)
    patch "/admin/promos/#{promo.id}", params: { promo: { title: "60% off" } }
    expect(promo.reload.title).to eq("60% off")
    expect { delete "/admin/promos/#{promo.id}" }.to change(Promo, :count).by(-1)
  end
end
