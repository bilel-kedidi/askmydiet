module Pro
  # Ends an admin's "Open as nutritionist" session and returns to the back office, where the admin is still signed in.
  class ImpersonationsController < BaseController
    def destroy
      nutritionist = current_nutritionist
      if impersonator
        Rails.logger.info("[impersonation] admin=#{impersonator.email} stopped as nutritionist=#{nutritionist.id}")
        session.delete(:pro_id)
        session.delete(:pro_at)
        session.delete(:impersonated_by)
        redirect_to admin_nutritionist_path(nutritionist)
      else
        redirect_to pro_root_path
      end
    end
  end
end
