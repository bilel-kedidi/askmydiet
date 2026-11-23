require "rails_helper"

RSpec.describe "Nutritionist invitations", type: :request do
  include ActiveSupport::Testing::TimeHelpers

  let(:nutritionist) { create(:nutritionist) }
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }

  def join(invite, as: headers)
    post "/api/v1/coach_link", params: { token: invite.token }, headers: as, as: :json
  end

  it "shows who is inviting before the user agrees" do
    invite = nutritionist.issue_invite!
    get "/api/v1/coach_invites/#{invite.token}", headers: headers
    expect(json["nutritionist"]).to eq("name" => "Dr Nina Martin")
  end

  it "links the user and gives premium while linked" do
    expect(user.premium?).to be(false)
    join nutritionist.issue_invite!
    expect(response).to have_http_status(:created)
    expect(json).to include("linked" => true)

    get "/api/v1/subscription", headers: headers
    expect(json).to include("plan" => "premium", "premium" => true, "sponsored_by" => "Dr Nina Martin", "ads_enabled" => false)

    delete "/api/v1/coach_link", headers: headers
    expect(response).to have_http_status(:no_content)
    expect(user.reload.premium?).to be(false)
  end

  it "tells the client when the sponsored Premium ends and when it has to be renewed" do
    join nutritionist.issue_invite!
    user.coach_link.update!(expires_at: 10.days.from_now)
    get "/api/v1/subscription", headers: headers
    expect(json).to include("premium" => true, "sponsored_by" => "Dr Nina Martin", "sponsor_expired_by" => nil)
    expect(Time.zone.parse(json["sponsored_until"])).to be_within(1.second).of(user.coach_link.expires_at)

    travel_to(11.days.from_now) do
      get "/api/v1/subscription", headers: headers
      expect(json).to include("premium" => false, "sponsored_by" => nil, "sponsored_until" => nil, "sponsor_expired_by" => "Dr Nina Martin", "upgrade_available" => true)
      get "/api/v1/coach_link", headers: headers
      expect(json["nutritionist"]).to be_present # still linked: only the sponsored Premium ended
    end
  end

  it "accepts an invite only once" do
    invite = nutritionist.issue_invite!
    join invite
    join invite, as: auth_headers(create(:user))
    expect(response).to have_http_status(:unprocessable_content)
    expect(json["error"]["code"]).to eq("invalid_invite")
  end

  it "refuses unknown and expired invites" do
    post "/api/v1/coach_link", params: { token: "nope" }, headers: headers, as: :json
    expect(json["error"]["code"]).to eq("invalid_invite")

    invite = nutritionist.issue_invite!
    invite.update!(expires_at: 1.minute.ago)
    join invite
    expect(response).to have_http_status(:unprocessable_content)
    get "/api/v1/coach_invites/#{invite.token}", headers: headers
    expect(response).to have_http_status(:not_found)
  end

  it "stops at the places the nutritionist's plan allows" do
    create_list(:user, Nutritionist::PLANS["starter"]).each { |u| CoachLink.create!(user: u, nutritionist: nutritionist) }
    expect(nutritionist.seats_left).to eq(0)
    invite = nutritionist.coach_invites.create!(expires_at: 1.day.from_now) # e.g. issued before a downgrade
    join invite
    expect(json["error"]["code"]).to eq("nutritionist_full")
    expect(user.reload.coach_link).to be_nil
  end

  it "counts open invitations against the places" do
    4.times { nutritionist.issue_invite! }
    create(:user).then { |u| CoachLink.create!(user: u, nutritionist: nutritionist) }
    expect(nutritionist.seats_left).to eq(0)
  end

  it "ends the premium access when the nutritionist's plan lapses" do
    join nutritionist.issue_invite!
    nutritionist.update!(plan_expires_at: 1.day.ago)
    expect(user.reload.premium?).to be(false)
    get "/api/v1/coach_invites/#{nutritionist.coach_invites.create!(expires_at: 1.day.from_now).token}", headers: headers
    expect(response).to have_http_status(:not_found)
  end

  it "moves a user who scans another nutritionist's code" do
    join nutritionist.issue_invite!
    other = create(:nutritionist)
    join other.issue_invite!
    expect(user.reload.nutritionist).to eq(other)
  end

  it "requires a signed-in user" do
    get "/api/v1/coach_link"
    expect(response).to have_http_status(:unauthorized)
  end
end
