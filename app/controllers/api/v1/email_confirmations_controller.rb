module Api
  module V1
    class EmailConfirmationsController < BaseController
      skip_before_action :authenticate!, only: :update
      rate_limit to: 5, within: 1.hour, only: :create, with: -> { render_error("rate_limited", "Too many attempts", status: :too_many_requests) }

      # Resend the confirmation email (signed-in user).
      def create
        unless current_user.email_confirmed?
          EmailConfirmationMailer.with(user: current_user, token: current_user.generate_token_for(:email_confirmation)).confirm.deliver_later
        end
        head :no_content
      end

      # Opened from the emailed deep link; no session needed.
      def update
        user = User.find_by_token_for(:email_confirmation, params.require(:token))
        return render_error("invalid_token", "This confirmation link is invalid or has expired") unless user

        user.update_column(:email_confirmed_at, Time.current) unless user.email_confirmed?
        head :no_content
      end
    end
  end
end
