module Api
  module V1
    class DevicesController < BaseController
      # Idempotent: re-registering a token (even from another user on the same phone) reassigns it.
      def create
        device = Device.find_or_initialize_by(expo_push_token: params.dig(:device, :expo_push_token))
        device.update!(user: current_user, platform: params.dig(:device, :platform))
        render_resource DeviceResource, device, status: :created
      end

      def destroy
        current_user.devices.find_by!(expo_push_token: params[:token]).destroy!
        head :no_content
      end
    end
  end
end
