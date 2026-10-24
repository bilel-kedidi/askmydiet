module Api
  module V1
    # Apple Health / Health Connect sync. The app reads the platform store (after the user grants permission on the
    # device) and sends batches here; nothing is ever pulled from the platform by the server.
    class HealthController < BaseController
      before_action :require_connection, only: %i[sync pending_exports mark_exported]

      def show
        render json: status_json
      end

      def connect
        source = params.require(:source)
        unless User::HEALTH_SOURCES.include?(source)
          return render_error("validation_failed", "Unknown health source", details: { source: [ "is not valid" ] }, status: :unprocessable_content)
        end

        current_user.update!(health_source: source, health_connected_at: current_user.health_connected_at || Time.current)
        render json: status_json, status: :created
      end

      def update
        current_user.update!(share_activity_with_coach: params.require(:share_activity_with_coach) == true || params[:share_activity_with_coach].to_s == "true") if current_user.health_connected?
        render json: status_json
      end

      # Disconnect: deletes everything that was synced; manual entries stay.
      def disconnect
        current_user.disconnect_health!
        head :no_content
      end

      def sync
        data = params.permit(
          weights: %i[external_id measured_at weight_kg],
          workouts: %i[external_id workout_type started_at duration_min calories_burned],
          activity: %i[date steps active_kcal]
        )
        result = HealthSync.new(current_user).call(weights: list(data[:weights]), workouts: list(data[:workouts]), activity: list(data[:activity]))
        render json: { weights: result.weights.to_h, workouts: result.workouts.to_h, activity: result.activity.to_h, errors: result.errors }
      rescue HealthSync::TooLarge => e
        render_error("too_large", e.message, status: :payload_too_large)
      end

      # A confirmable suggestion to change the activity level (and the calorie target with it), or null.
      def activity_suggestion
        s = ActivityRecalibration.new(current_user).call
        render json: { suggestion: s&.to_h }
      end

      def dismiss_activity_suggestion
        current_user.update_column(:health_nudge_dismissed_at, Time.current)
        head :no_content
      end

      # Manual weigh-ins not yet written to Health (the app writes them, then marks them exported).
      def pending_exports
        scope = current_user.weigh_ins.where(source: "manual", exported_at: nil).order(:measured_on).limit(100)
        render json: { data: scope.map { |w| { id: w.id, measured_on: w.measured_on, weight_kg: w.weight_kg.to_f } } }
      end

      def mark_exported
        ids = Array(params[:ids]).first(100)
        count = current_user.weigh_ins.where(id: ids, source: "manual", exported_at: nil).update_all(exported_at: Time.current)
        render json: { marked: count }
      end

      private

      def require_connection
        render_error("not_connected", "Connect Apple Health or Health Connect first", status: :conflict) unless current_user.health_connected?
      end

      def list(value) = Array(value).map { |item| item.to_h.symbolize_keys }

      def status_json
        {
          connected: current_user.health_connected?,
          source: current_user.health_source,
          connected_at: current_user.health_connected_at,
          last_synced_at: current_user.health_last_synced_at,
          share_activity_with_coach: current_user.share_activity_with_coach
        }
      end
    end
  end
end
