module Api
  module V1
    class PlanItemsController < BaseController
      before_action :set_item, only: %i[show update destroy]

      def index
        render_collection PlanItemResource, current_user.plan_items.order(:time_of_day, :created_at)
      end

      def show = render_resource(PlanItemResource, @item)

      def create
        item = current_user.plan_items.create!(item_params)
        render_resource PlanItemResource, item, status: :created
      end

      def update
        @item.update!(item_params)
        render_resource PlanItemResource, @item
      end

      def destroy
        @item.destroy!
        head :no_content
      end

      private

      def set_item = @item = current_user.plan_items.find(params[:id])

      def item_params
        params.expect(plan_item: [ :kind, :title, :category, :time_of_day, :target_calories, :target_duration_min,
                                   :active, { days_of_week: [] } ])
      end
    end
  end
end
