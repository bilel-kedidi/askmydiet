module Pro
  class InvitesController < BaseController
    def create
      return redirect_to(pro_root_path, alert: "Your plan has expired.") unless current_nutritionist.active?
      if current_nutritionist.seats_left.zero?
        return redirect_to(pro_root_path, alert: "All #{current_nutritionist.client_limit} places of your #{current_nutritionist.plan} plan are used.")
      end

      invite = current_nutritionist.issue_invite!(label: params[:label].to_s.strip.first(80))
      redirect_to pro_invite_path(invite)
    end

    def show
      @invite = current_nutritionist.coach_invites.find(params[:id])
    end

    def destroy
      current_nutritionist.pending_invites.find(params[:id]).destroy!
      redirect_to pro_root_path, notice: "Invitation cancelled."
    end
  end
end
