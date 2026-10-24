module AuthHelpers
  def auth_headers(user)
    _session, token = Session.issue_for(user)
    { "Authorization" => "Bearer #{token}" }
  end

  def json = JSON.parse(response.body)
end

RSpec.configure do |c|
  c.include AuthHelpers, type: :request
  c.include ActiveJob::TestHelper, type: :request
end
