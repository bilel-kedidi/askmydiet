module Api
  module V1
    # The only way into the mobile app: "Continue with Google". Signs in the matching account, or creates one.
    class GoogleAuthsController < BaseController
      skip_before_action :authenticate!
      rate_limit to: 20, within: 5.minutes, only: :create, with: -> { render_error("rate_limited", "Too many attempts", status: :too_many_requests) }

      def create
        identity = GoogleIdToken.verify(params[:id_token].to_s)
        user, created = find_or_create_user(identity)
        _session, token = Session.issue_for(user, device_name: params[:device_name], ip_address: request.remote_ip)
        render json: { user: UserResource.new(user).to_h, token: token }, status: created ? :created : :ok
      rescue GoogleIdToken::Invalid
        render_error("invalid_credentials", "Google sign-in failed", status: :unauthorized)
      end

      private

      def find_or_create_user(identity)
        user = User.find_by(google_sub: identity.sub) || User.find_by(email: identity.email.strip.downcase)
        if user
          user.update!(google_sub: identity.sub) if user.google_sub.blank?
          user.update_column(:email_confirmed_at, Time.current) unless user.email_confirmed?
          return [ user, false ]
        end

        user = User.transaction do
          User.create!(
            email: identity.email, google_sub: identity.sub, name: params[:name].presence || identity.name,
            password: SecureRandom.base58(32), email_confirmed_at: Time.current,
            **device_attributes
          ).tap { |u| u.start_trial! if TrialClaim.claim(params[:device_id]) }
        end
        [ user, true ]
      end

      # Only what the app actually sent; anything missing keeps the column default.
      def device_attributes
        params.permit(:time_zone, :unit_system, :locale).to_h.symbolize_keys.compact_blank
      end
    end
  end
end
