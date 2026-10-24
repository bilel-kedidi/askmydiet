require "net/http"

# Thin client for the Expo push API. Returns tickets in the same order as the messages.
class ExpoPush
  ENDPOINT = URI("https://exp.host/--/api/v2/push/send")
  BATCH = 100

  def deliver(messages)
    messages.each_slice(BATCH).flat_map { |batch| post(batch) }
  end

  private

  def post(batch)
    res = Net::HTTP.post(ENDPOINT, batch.to_json, "Content-Type" => "application/json", "Accept" => "application/json")
    raise "Expo push failed: #{res.code}" unless res.is_a?(Net::HTTPSuccess)

    JSON.parse(res.body).fetch("data")
  end
end
