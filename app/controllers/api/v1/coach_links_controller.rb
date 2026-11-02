module Api
  module V1
    # A user's link to a nutritionist, made by scanning the QR code the nutritionist shows. Joining gives premium access
    # (while the nutritionist's plan is active) and lets the nutritionist see the user's logs. The user can leave any time.
    class CoachLinksController < BaseController
      rate_limit to: 30, within: 1.hour, only: %i[preview create], with: -> { render_error("rate_limited", "Too many attempts", status: :too_many_requests) }

      def show
        render json: link_json(current_user.nutritionist)
      end

      # What the scanning user is shown before agreeing: who is inviting them.
      def preview
        invite = CoachInvite.pending.includes(:nutritionist).find_by(token: params[:token].to_s)
        return render_error("invalid_invite", "This invitation is no longer valid", status: :not_found) unless invite&.nutritionist&.active?

        render json: { nutritionist: { name: invite.nutritionist.name } }
      end

      def create
        invite = CoachInvite.find_by(token: params.require(:token).to_s)
        return render_error("invalid_invite", "This invitation is no longer valid", status: :not_found) unless invite

        invite.redeem!(current_user)
        current_user.reload
        render json: link_json(current_user.nutritionist), status: :created
      rescue CoachInvite::Unusable => e
        render_error(e.code, e.code == "nutritionist_full" ? "This nutritionist has no free place" : "This invitation is no longer valid")
      end

      def destroy
        current_user.coach_link&.destroy!
        head :no_content
      end

      private

      def link_json(nutritionist)
        { linked: nutritionist.present?, nutritionist: nutritionist && { name: nutritionist.name } }
      end
    end
  end
end
