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
        render json: { fast: current_fast && FastResource.new(current_fast).to_h, protocols: protocols_payload }
      end

      def create
        attrs = params.expect(fast: %i[protocol target_hours started_at])
        protocol = attrs[:protocol].to_s
        return render_error("premium_required", "This fasting plan is part of Premium", details: { upgrade: true }, status: :forbidden) if Fast.premium_protocol?(protocol) && !current_user.premium?
        return render_error("fast_in_progress", "You already have a fast running", status: :conflict) if current_fast

        fast = current_user.fasts.new(protocol: protocol, started_at: attrs[:started_at].presence || Time.current)
        fast.target_hours = Integer(attrs[:target_hours]) if protocol == "custom"
        fast.save!
        render_resource FastResource, fast, status: :created
      end

      def end_fast
        fast = current_fast or raise ActiveRecord::RecordNotFound
        fast.update!(ended_at: Time.current)
        render_resource FastResource, fast
      end

      def destroy
        current_user.fasts.find(params[:id]).destroy!
        head :no_content
      end

      private

      def current_fast = (@current_fast ||= current_user.fasts.active.first)

      def protocols_payload
        Fast::PROTOCOLS.map do |key, hours|
          { key: key, hours: hours, premium: Fast.premium_protocol?(key), available: current_user.premium? || !Fast.premium_protocol?(key) }
        end
      end
    end
  end
end
