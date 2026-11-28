module Api
  module V1
    # Habit challenges, one at a time. Free for everyone.
    class ChallengesController < BaseController
      def index
        render json: ChallengeBoard.new(current_user).call
      end

      def create
        key = params.expect(challenge: [ :key ])[:key].to_s
        return render_error("validation_failed", "Unknown challenge", details: { key: [ "is not valid" ] }, status: :unprocessable_content) unless Challenge::CATALOG.key?(key)
        return render_error("not_connected", "Connect Apple Health or Health Connect first", status: :conflict) if key == "steps" && !current_user.health_connected?

        current_user.challenges.active.each { |c| c.settle! }
        return render_error("challenge_in_progress", "You already have a challenge running", status: :conflict) if current_user.challenges.active.exists?

        current_user.challenges.create!(key: key, started_on: current_user.today, threshold: threshold_for(key))
        render json: ChallengeBoard.new(current_user).call, status: :created
      rescue ActiveRecord::RecordNotUnique
        render_error("challenge_in_progress", "You already have a challenge running", status: :conflict)
      end

      # Stops the running challenge. Badges already won stay.
      def destroy
        current_user.challenges.active.find(params[:id]).update!(closed_at: Time.current)
        head :no_content
      end

      private

      def threshold_for(key)
        case key
        when "water" then current_user.profile&.water_target_ml || 2000
        when "steps" then current_user.profile&.step_target || Profile::DEFAULT_STEP_TARGET
        end
      end
    end
  end
end
