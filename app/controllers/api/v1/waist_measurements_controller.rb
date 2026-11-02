module Api
  module V1
    class WaistMeasurementsController < BaseController
      def index
        scope = current_user.waist_measurements.where(measured_on: date_range).order(measured_on: :desc).limit(MAX_PAGE)
        render_collection WaistMeasurementResource, scope
      end

      # Measuring again on the same day replaces the earlier figure.
      def create
        attrs = params.expect(waist_measurement: [ :measured_on, :waist_cm ])
        record = current_user.waist_measurements.find_or_initialize_by(measured_on: attrs[:measured_on].presence || current_user.today)
        record.update!(waist_cm: attrs[:waist_cm])
        render_resource WaistMeasurementResource, record, status: :created
      end

      def destroy
        current_user.waist_measurements.find(params[:id]).destroy!
        head :no_content
      end
    end
  end
end
