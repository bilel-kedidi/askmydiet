class WaistMeasurementResource < ApplicationResource
  attributes :id, :measured_on
  decimals :waist_cm
end
