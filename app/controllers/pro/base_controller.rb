module Pro
  # The nutritionists' web area. Cookie session like the admin back office, kept apart from the mobile API's tokens; a
  # nutritionist only ever reaches the users linked to them.
  class BaseController < ActionController::Base
    SESSION_TTL = 12.hours

    layout "pro"
    protect_from_forgery with: :exception
    before_action :require_nutritionist
    helper_method :current_nutritionist, :client
    helper ProChartsHelper

    private

    def current_nutritionist
      return @current_nutritionist if defined?(@current_nutritionist)

      signed_in_at = session[:pro_at].to_i
      @current_nutritionist = Nutritionist.find_by(id: session[:pro_id]) if signed_in_at.positive? && Time.at(signed_in_at) > SESSION_TTL.ago
    end

    def require_nutritionist
      return if current_nutritionist

      reset_session
      redirect_to pro_login_path
    end

    def client
      @client ||= current_nutritionist.clients.find(params[:id])
    end
  end
end
