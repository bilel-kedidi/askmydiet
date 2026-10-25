module Api
  module V1
    # Public (no sign-in): a client that is too old must be able to find out, even if it can't log in any more.
    class AppVersionsController < BaseController
      skip_before_action :authenticate!

      def show
        info = AppVersion.for(params[:platform].to_s)
        return render_error("bad_request", "platform must be ios or android", status: :bad_request) unless info

        render json: info.to_h
      end
    end
  end
end
