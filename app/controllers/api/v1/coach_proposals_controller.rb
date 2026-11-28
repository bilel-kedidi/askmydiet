module Api
  module V1
    class CoachProposalsController < BaseController
      before_action :set_proposal

      def show = render_resource(PlanChangeProposalResource, @proposal)

      def accept
        return render_error("not_pending", "This suggestion was already handled", status: :conflict) unless @proposal.pending?

        @proposal.accept!
        render_resource PlanChangeProposalResource, @proposal
      rescue ActiveRecord::RecordInvalid => e
        code = e.record.errors.added?(:base, :wellbeing_paused) ? "wellbeing_paused" : "validation_failed"
        render_error(code, e.record.errors.full_messages.to_sentence, status: code == "wellbeing_paused" ? :forbidden : :unprocessable_content)
      end

      def reject
        return render_error("not_pending", "This suggestion was already handled", status: :conflict) unless @proposal.pending?

        @proposal.reject!
        render_resource PlanChangeProposalResource, @proposal
      end

      private

      def set_proposal = @proposal = current_user.plan_change_proposals.find(params[:id])
    end
  end
end
