module Api
  module V1
    # The user's current plan, what it includes, and today's usage against it. Plans are changed only on the
    # server (subscription webhook / rake plan:set), never through this API.
    class SubscriptionsController < BaseController
      def show
        limiter = Coach::RateLimiter.new(current_user)
        limits = limiter.limits
        usage = limiter.status

        render json: {
          plan: current_user.effective_plan,
          premium: current_user.premium?,
          sponsored_by: current_user.sponsored? ? current_user.nutritionist.name : nil,
          sponsored_until: current_user.sponsored? ? current_user.coach_link.expires_at : nil,
          sponsor_expired_by: current_user.sponsor_expired? ? current_user.nutritionist.name : nil,
          expires_at: current_user.premium? && !current_user.sponsored? ? current_user.plan_expires_at : nil,
          limits: { coach_messages_per_day: limits.coach_messages_per_day, estimates_per_day: limits.estimates_per_day },
          usage: { coach_messages_today: usage[:messages_today], estimates_today: usage[:estimates_today] },
          features: { ai_checkins: limits.ai_checkins, recipe_catalog: Features.enabled?(:recipe_catalog, current_user) },
          ads_enabled: current_user.show_ads?,
          trial: current_user.trial?,
          upgrade_available: !current_user.premium? || current_user.trial?,
          premium_limits: premium_summary
        }
      end

      private

      def premium_summary
        l = PlanLimits.for_plan("premium")
        { coach_messages_per_day: l.coach_messages_per_day, estimates_per_day: l.estimates_per_day, ai_checkins: l.ai_checkins, ads: l.ads }
      end
    end
  end
end
