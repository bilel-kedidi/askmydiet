require "rails_helper"

RSpec.describe ExpoPush do
  it "posts the batch over TLS with short timeouts and returns the tickets" do
    http = instance_double(Net::HTTP)
    response = instance_double(Net::HTTPOK, body: { data: [ { status: "ok" } ] }.to_json)
    allow(response).to receive(:is_a?).with(Net::HTTPSuccess).and_return(true)
    allow(http).to receive(:post).and_return(response)
    allow(Net::HTTP).to receive(:start).and_yield(http).and_return(response)

    expect(described_class.new.deliver([ { to: "ExponentPushToken[x]" } ])).to eq([ { "status" => "ok" } ])
    expect(Net::HTTP).to have_received(:start).with("exp.host", 443, use_ssl: true, open_timeout: 5, read_timeout: 10, write_timeout: 10)
    expect(http).to have_received(:post).with("/--/api/v2/push/send", [ { to: "ExponentPushToken[x]" } ].to_json, hash_including("Content-Type" => "application/json"))
  end
end
