module Api
  module V1
    class CoachUsagesController < BaseController
      def show
        s = Coach::RateLimiter.new(current_user).status
        render json: { plan: current_user.effective_plan, messages_today: s[:messages_today], messages_limit: s[:messages_limit],
                       tokens_today: s[:tokens_today], cost_usd_today: (s[:cost_micros_today] / 1_000_000.0).round(4),
                       cost_usd_limit: (s[:cost_micros_limit] / 1_000_000.0).round(2) }
      end
    end
  end
end
