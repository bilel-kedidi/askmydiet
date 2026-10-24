class WeighInResource < ApplicationResource
  attributes :id, :measured_on, :note
  decimals :weight_kg
end
