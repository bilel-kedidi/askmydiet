require "rails_helper"
require "host_split"

RSpec.describe HostSplit do
  let(:inner) { ->(_env) { [ 200, {}, [ "ok" ] ] } }
  let(:app) { described_class.new(inner, api_host: "api.example.com", web_host: "app.example.com") }

  def status(host, path) = app.call(Rack::MockRequest.env_for("http://#{host}#{path}", "HTTP_HOST" => host)).first

  it "serves only the API and the health check on the API host" do
    expect(status("api.example.com", "/api/v1/dashboard")).to eq(200)
    expect(status("api.example.com", "/up")).to eq(200)
    expect(status("api.example.com", "/admin")).to eq(404)
    expect(status("api.example.com", "/pro/login")).to eq(404)
    expect(status("api.example.com", "/apixyz")).to eq(404)
  end

  it "serves only the nutritionist and admin pages on the web host, and sends / to /pro" do
    expect(status("app.example.com", "/pro/login")).to eq(200)
    expect(status("app.example.com", "/admin/users")).to eq(200)
    expect(status("app.example.com", "/up")).to eq(200)
    expect(status("app.example.com", "/api/v1/auth/google")).to eq(404)
    expect(status("app.example.com", "/")).to eq(302)
  end

  it "ignores other hosts (config.hosts decides those) and the port" do
    expect(status("localhost", "/admin")).to eq(200)
    expect(status("API.example.com:443", "/admin")).to eq(404)
  end
end
