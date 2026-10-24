# Sends a push to all of a user's devices and prunes tokens Expo reports as dead.
class PushNotifier
  def initialize(client: ExpoPush.new)
    @client = client
  end

  def notify(user, title:, body: nil, data: {})
    devices = user.devices.to_a
    return 0 if devices.empty?

    messages = devices.map { |d| { to: d.expo_push_token, title: title, body: body, data: data, sound: "default" }.compact }
    tickets = @client.deliver(messages)
    devices.zip(tickets).each do |device, ticket|
      device.destroy if ticket && ticket.dig("details", "error") == "DeviceNotRegistered"
    end
    tickets.count { |t| t["status"] == "ok" }
  end
end
