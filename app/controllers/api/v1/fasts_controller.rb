module Api
  module V1
    # Intermittent-fasting tracker. The free plan gets the basic windows; longer ones and custom lengths are premium.
    class FastsController < BaseController
      def index
        scope = current_user.fasts.order(started_at: :desc).limit(MAX_PAGE)
        scope = scope.where(started_at: date_range.begin.beginning_of_day..) if params[:from]
        render_collection FastResource, scope
      end

      # The running fast, or null, plus the protocols this plan can start.
      def current
        render json: { fast: current_fast && FastResource.new(current_fast).to_h, protocols: protocols_payload,
                       meal_logged_at: current_fast&.meal_logged_during(current_user.time_zone),
                       wellbeing_max_hours: current_user.coach_safety_mode? ? Fast::WELLBEING_MAX_HOURS : nil }
      end

      def create
        attrs = params.expect(fast: %i[protocol target_hours started_at])
        protocol = attrs[:protocol].to_s
        hours = protocol == "custom" ? attrs[:target_hours] : Fast::PROTOCOLS[protocol]
        if current_user.coach_safety_mode? && Fast.too_long_for_wellbeing?(hours)
          return render_error("wellbeing_paused", I18n.t("server.wellbeing.fast_limit", n: Fast::WELLBEING_MAX_HOURS), status: :forbidden)
        end
        return render_error("premium_required", "This fasting plan is part of Premium", details: { upgrade: true }, status: :forbidden) if Fast.premium_protocol?(protocol) && !current_user.premium?
        return render_error("fast_in_progress", "You already have a fast running", status: :conflict) if current_fast

        fast = current_user.fasts.new(protocol: protocol, started_at: attrs[:started_at].presence || Time.current)
        fast.target_hours = Integer(attrs[:target_hours]) if protocol == "custom"
        fast.save!
        render_resource FastResource, fast, status: :created
      end

      # `ended_at` says when the user really stopped, for those who forgot to press the button. Defaults to now.
      def end_fast
        fast = current_fast or raise ActiveRecord::RecordNotFound
        ended_at = params[:ended_at].present? ? parse_time(params[:ended_at]) : Time.current
        return render_error("validation_failed", "Invalid end time", details: { ended_at: [ "is not valid" ] }, status: :unprocessable_content) unless ended_at

        fast.update!(ended_at: ended_at)
        render_resource FastResource, fast
      end

      def destroy
        current_user.fasts.find(params[:id]).destroy!
        head :no_content
      end

      private

      def parse_time(value)
        Time.iso8601(value.to_s)
      rescue ArgumentError
        nil
      end

      def current_fast = (@current_fast ||= current_user.fasts.active.first)

      def protocols_payload
        wellbeing = current_user.coach_safety_mode?
        Fast::PROTOCOLS.map do |key, hours|
          locked = if wellbeing && (hours.nil? || Fast.too_long_for_wellbeing?(hours)) then "wellbeing"
          elsif !current_user.premium? && Fast.premium_protocol?(key) then "premium"
          end
          { key: key, hours: hours, premium: Fast.premium_protocol?(key), available: locked.nil?, locked: locked }
        end
      end
    end
  end
end
