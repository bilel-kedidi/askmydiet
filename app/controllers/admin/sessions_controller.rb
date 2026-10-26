module Admin
  class SessionsController < BaseController
    skip_before_action :require_admin, only: %i[new create]

    def new
      redirect_to admin_root_path if current_admin
    end

    def create
      user = User.find_by(email: params[:email].to_s.strip.downcase)
      # One generic failure for unknown email, wrong password and non-admin, so the form reveals nothing.
      if user&.admin? && user.authenticate(params[:password].to_s)
        reset_session
        session[:admin_id] = user.id
        session[:admin_at] = Time.current.to_i
        redirect_to admin_root_path
      else
        flash.now[:alert] = "Invalid email or password."
        render :new, status: :unprocessable_entity
      end
    end

    def destroy
      reset_session
      redirect_to admin_login_path
    end
  end
end
