module Api
  module V1
    class PasswordResetsController < BaseController
      skip_before_action :authenticate!
      rate_limit to: 5, within: 1.hour, only: :create, with: -> { render_error("rate_limited", "Too many attempts", status: :too_many_requests) }

      # Always 204 so the endpoint does not reveal which emails are registered.
      def create
        user = User.find_by(email: params[:email].to_s.strip.downcase)
        PasswordResetMailer.with(user: user, token: user.generate_token_for(:password_reset)).reset.deliver_later if user
        head :no_content
      end

      def update
        user = User.find_by_token_for(:password_reset, params.require(:token))
        return render_error("invalid_token", "Reset link is invalid or has expired") unless user

        user.update!(password: params.require(:password))
        user.sessions.destroy_all
        head :no_content
      end
    end
  end
end
