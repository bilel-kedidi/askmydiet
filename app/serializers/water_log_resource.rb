class WaterLogResource < ApplicationResource
  attributes :id, :logged_on, :amount_ml
  attribute(:logged_at) { |w| w.logged_at.iso8601 }
end
