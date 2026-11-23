module Pro
  # The nutritionists' web area. Cookie session like the admin back office, kept apart from the mobile API's tokens; a
  # nutritionist only ever reaches the users linked to them.
  class BaseController < ActionController::Base
    SESSION_TTL = 12.hours

    layout "pro"
    protect_from_forgery with: :exception
    before_action :require_nutritionist
    helper_method :current_nutritionist, :client, :impersonator
    helper ProChartsHelper

    private

    def current_nutritionist
      return @current_nutritionist if defined?(@current_nutritionist)

      signed_in_at = session[:pro_at].to_i
      # An impersonated session only lives as long as the admin who opened it is still validly signed in.
      return @current_nutritionist = nil if session[:impersonated_by].present? && !impersonator

      @current_nutritionist = Nutritionist.find_by(id: session[:pro_id]) if signed_in_at.positive? && Time.at(signed_in_at) > SESSION_TTL.ago
    end

    # The admin behind this session when they opened it through "Open as nutritionist" (and are still a valid admin).
    def impersonator
      return @impersonator if defined?(@impersonator)

      admin_fresh = session[:admin_at].to_i.positive? && Time.at(session[:admin_at].to_i) > Admin::BaseController::SESSION_TTL.ago
      @impersonator = session[:impersonated_by].present? && admin_fresh ? User.find_by(id: session[:impersonated_by], admin: true) : nil
    end

    def require_nutritionist
      return if current_nutritionist

      # Only forget the nutritionist side: an admin's back-office login may share this cookie.
      %i[pro_id pro_at impersonated_by].each { |key| session.delete(key) }
      redirect_to pro_login_path
    end

    def client
      @client ||= current_nutritionist.clients.find(params[:id])
    end
  end
end
