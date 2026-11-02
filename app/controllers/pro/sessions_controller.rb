module Pro
  class SessionsController < BaseController
    skip_before_action :require_nutritionist, only: %i[new create]

    def new
      redirect_to pro_root_path if current_nutritionist
    end

    def create
      nutritionist = Nutritionist.find_by(email: params[:email].to_s.strip.downcase)
      if nutritionist&.authenticate(params[:password].to_s)
        reset_session
        session[:pro_id] = nutritionist.id
        session[:pro_at] = Time.current.to_i
        redirect_to pro_root_path
      else
        flash.now[:alert] = "Invalid email or password."
        render :new, status: :unprocessable_entity
      end
    end

    def destroy
      reset_session
      redirect_to pro_login_path
    end
  end
end
