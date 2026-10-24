module Api
  module V1
    class SessionsController < BaseController
      skip_before_action :authenticate!, only: :create
      rate_limit to: 10, within: 3.minutes, only: :create, with: -> { render_error("rate_limited", "Too many attempts", status: :too_many_requests) }

      def create
        user = User.authenticate_by(email: params[:email].to_s.strip.downcase, password: params[:password].to_s)
        return render_error("invalid_credentials", "Invalid email or password", status: :unauthorized) unless user

        _session, token = Session.issue_for(user, device_name: params[:device_name], ip_address: request.remote_ip)
        render json: { user: UserResource.new(user).to_h, token: token }
      end

      def destroy
        Current.session.destroy!
        head :no_content
      end
    end
  end
end
