require "rails_helper"

RSpec.describe PushNotifier do
  let(:user) { create(:user) }

  it "sends to every device and counts successes" do
    create_list(:device, 2, user: user)
    client = instance_double(ExpoPush, deliver: [ { "status" => "ok" }, { "status" => "ok" } ])

    expect(described_class.new(client: client).notify(user, title: "Hi")).to eq(2)
    expect(client).to have_received(:deliver) { |msgs| expect(msgs.map { |m| m[:title] }).to eq(%w[Hi Hi]) }
  end

  it "removes devices Expo reports as unregistered" do
    good, dead = create_list(:device, 2, user: user)
    tickets = [ { "status" => "ok" }, { "status" => "error", "details" => { "error" => "DeviceNotRegistered" } } ]
    allow(user.devices).to receive(:to_a).and_return([ good, dead ])
    client = instance_double(ExpoPush, deliver: tickets)

    described_class.new(client: client).notify(user, title: "Hi")

    expect(Device.exists?(good.id)).to be(true)
    expect(Device.exists?(dead.id)).to be(false)
  end

  it "does nothing without devices" do
    client = instance_double(ExpoPush)
    expect(described_class.new(client: client).notify(user, title: "Hi")).to eq(0)
  end
end
