class EmailConfirmationMailer < ApplicationMailer
  def confirm
    @user = params[:user]
    @token = params[:token]
    mail to: @user.email, subject: "Confirm your email"
  end
end
