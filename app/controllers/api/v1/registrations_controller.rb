module Api
  module V1
    class RegistrationsController < BaseController
      skip_before_action :authenticate!
      rate_limit to: 10, within: 1.hour, only: :create, with: -> { render_error("rate_limited", "Too many attempts", status: :too_many_requests) }

      def create
        user = User.transaction do
          User.create!(params.expect(user: [ :email, :password, :name, :time_zone, :unit_system, :locale ])).tap do |u|
            u.start_trial! if TrialClaim.claim(params[:device_id])
          end
        end
        EmailConfirmationMailer.with(user: user, token: user.generate_token_for(:email_confirmation)).confirm.deliver_later
        _session, token = Session.issue_for(user, device_name: params[:device_name], ip_address: request.remote_ip)
        render json: { user: UserResource.new(user).to_h, token: token }, status: :created
      end
    end
  end
end
