require "net/http"

# Thin client for the Expo push API. Returns tickets in the same order as the messages.
class ExpoPush
  ENDPOINT = URI("https://exp.host/--/api/v2/push/send")
  BATCH = 100
  TIMEOUTS = { open_timeout: 5, read_timeout: 10, write_timeout: 10 }.freeze # Ruby's default is 60 s each

  def deliver(messages)
    messages.each_slice(BATCH).flat_map { |batch| post(batch) }
  end

  private

  def post(batch)
    res = Net::HTTP.start(ENDPOINT.host, ENDPOINT.port, use_ssl: true, **TIMEOUTS) do |http|
      http.post(ENDPOINT.path, batch.to_json, "Content-Type" => "application/json", "Accept" => "application/json")
    end
    raise "Expo push failed: #{res.code}" unless res.is_a?(Net::HTTPSuccess)

    JSON.parse(res.body).fetch("data")
  end
end
