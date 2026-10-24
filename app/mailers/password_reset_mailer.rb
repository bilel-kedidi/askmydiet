class PasswordResetMailer < ApplicationMailer
  def reset
    @user = params[:user]
    @token = params[:token]
    mail to: @user.email, subject: "Reset your password"
  end
end
