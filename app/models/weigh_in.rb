class WeighIn < ApplicationRecord
  belongs_to :user

  SOURCES = %w[manual apple_health health_connect].freeze

  scope :between, ->(from, to) { where(measured_on: from..to) }

  validates :source, inclusion: { in: SOURCES }
  validates :weight_kg, numericality: { greater_than: 30, less_than: 400 }
  validates :measured_on, presence: true, uniqueness: { scope: :user_id }

  before_validation { self.measured_on ||= user&.today }
end
