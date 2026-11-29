require "rails_helper"

RSpec.describe "Query counts on photo lists", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }

  def attach_photo(record)
    record.photo.attach(io: StringIO.new("x"), filename: "x.jpg", content_type: "image/jpeg", identify: false)
  end

  def queries_for(path)
    get path, headers: headers # warm up: one-off writes such as the session's last-used time
    count = count_queries { get path, headers: headers }
    expect(response).to have_http_status(:ok)
    count
  end

  it "does not grow with the number of meals" do
    add = -> { attach_photo(create(:meal_log, user: user, eaten_on: user.today)) }
    add.()
    one = queries_for("/api/v1/meal_logs")
    4.times { add.() }

    expect(queries_for("/api/v1/meal_logs")).to eq(one)
    expect(json["data"].map { |m| m["has_photo"] }).to eq([ true ] * 5)
  end

  it "does not grow with the number of coach messages and their recipes" do
    conversation = user.conversations.create!
    add = lambda do
      attach_photo(conversation.messages.create!(role: "user", content: "hi"))
      reply = conversation.messages.create!(role: "assistant", content: "here")
      attach_photo(user.recipes.create!(title: "Soup", ingredients: [ "water" ], steps: [ "boil" ], message: reply))
    end
    add.()
    one = queries_for("/api/v1/coach/conversation")
    4.times { add.() }

    expect(queries_for("/api/v1/coach/conversation")).to eq(one)
    expect(json["data"].count { |m| m["photo_path"] }).to eq(5)
    expect(json["data"].flat_map { |m| m["recipes"] }.map { |r| r["photo_path"] }.compact.size).to eq(5)
  end
end
