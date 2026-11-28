module Api
  module V1
    class SavedFoodsController < BaseController
      before_action :set_record, only: %i[update destroy]

      def index
        render_collection SavedFoodResource, current_user.saved_foods.with_portions_eaten.order(:name).limit(MAX_PAGE)
      end

      def create
        record = current_user.saved_foods.create!(record_params)
        render_resource SavedFoodResource, record, status: :created
      end

      def update
        @record.update!(record_params)
        render_resource SavedFoodResource, @record
      end

      def destroy
        @record.destroy!
        head :no_content
      end

      private

      def set_record = @record = current_user.saved_foods.find(params[:id])

      def record_params = params.expect(saved_food: %i[name serving calories protein_g carbs_g fat_g portions_left expires_on])
    end
  end
end
