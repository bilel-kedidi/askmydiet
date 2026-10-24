class WaterLog < ApplicationRecord
  belongs_to :user

  scope :between, ->(from, to) { where(logged_on: from..to) }

  validates :amount_ml, numericality: { only_integer: true, greater_than: 0, less_than_or_equal_to: 2000 }

  before_validation { self.logged_at ||= Time.current }
  before_validation { self.logged_on ||= user&.today }
end
