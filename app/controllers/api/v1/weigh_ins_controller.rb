module Api
  module V1
    class WeighInsController < BaseController
      before_action :set_record, only: %i[show update destroy]

      def index
        scope = current_user.weigh_ins.where(measured_on: date_range).order(measured_on: :desc, created_at: :desc).limit(MAX_PAGE)
        render_collection WeighInResource, scope
      end

      def show = render_resource(WeighInResource, @record)

      def create
        record = current_user.weigh_ins.create!(record_params)
        render_resource WeighInResource, record, status: :created
      end

      def update
        @record.update!(record_params)
        render_resource WeighInResource, @record
      end

      def destroy
        @record.destroy!
        head :no_content
      end

      private

      def set_record = @record = current_user.weigh_ins.find(params[:id])

      def record_params
        params.expect(weigh_in: [ :measured_on, :weight_kg, :note ])
      end
    end
  end
end
