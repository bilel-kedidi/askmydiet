class CoachCheckin < ApplicationRecord
  KINDS = %w[missed_day weekly daily after_overshoot low_intake].freeze

  belongs_to :user
  belongs_to :message, optional: true

  validates :kind, inclusion: { in: KINDS }
end
