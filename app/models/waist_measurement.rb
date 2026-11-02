class WaistMeasurement < ApplicationRecord
  belongs_to :user

  scope :between, ->(from, to) { where(measured_on: from..to) }

  validates :waist_cm, numericality: { greater_than: 30, less_than: 250 }
  validates :measured_on, presence: true, uniqueness: { scope: :user_id }

  before_validation { self.measured_on ||= user&.today }
end
