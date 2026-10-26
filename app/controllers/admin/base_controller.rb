module Admin
  # Server-rendered back office. Separate from the token-authenticated JSON API: it signs in with an email and password
  # into a cookie session, only for users flagged `admin`, and the session expires after a few hours.
  class BaseController < ActionController::Base
    SESSION_TTL = 8.hours

    layout "admin"
    protect_from_forgery with: :exception
    before_action :require_admin
    helper_method :current_admin

    private

    def current_admin
      return @current_admin if defined?(@current_admin)

      signed_in_at = session[:admin_at].to_i
      @current_admin = User.find_by(id: session[:admin_id], admin: true) if signed_in_at.positive? && Time.at(signed_in_at) > SESSION_TTL.ago
    end

    def require_admin
      return if current_admin

      reset_session
      redirect_to admin_login_path
    end
  end
end
