module Api
  module V1
    # The offer to pitch right now, or null. Only for users who can still upgrade (free plan or trial); `server_time`
    # lets the app run its countdown against our clock rather than a phone clock that may be wrong.
    class PromosController < BaseController
      def show
        now = Time.current
        promo = Promo.current(now) if !current_user.premium? || current_user.trial?
        render json: { promo: promo && PromoResource.new(promo).to_h, server_time: now }
      end
    end
  end
end
