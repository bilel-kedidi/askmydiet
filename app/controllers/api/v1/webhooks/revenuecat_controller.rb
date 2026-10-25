module Api
  module V1
    module Webhooks
      # Called by RevenueCat on every purchase, renewal, cancellation and expiry. Authenticated by a shared secret
      # (REVENUECAT_WEBHOOK_AUTH, set as the Authorization header value in the RevenueCat dashboard). Fails closed.
      class RevenuecatController < BaseController
        skip_before_action :authenticate!
        before_action :verify_secret

        def create
          result = RevenueCatEvent.new(params.to_unsafe_h).call
          Rails.logger.info("RevenueCat webhook: #{result.status} (#{result.detail})")
          head :ok # always 2xx once authenticated, so RevenueCat does not retry events we deliberately ignore
        end

        private

        def verify_secret
          expected = ENV["REVENUECAT_WEBHOOK_AUTH"].to_s
          given = request.authorization.to_s
          return if expected.present? && ActiveSupport::SecurityUtils.secure_compare(given, expected)

          render_error("unauthorized", "Invalid webhook secret", status: :unauthorized)
        end
      end
    end
  end
end
