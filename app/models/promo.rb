# A time-boxed offer (Black Friday, New Year...) created by an admin and shown as a countdown popup to free users when
# they open the app. With a `cta_url` the button leaves the app for that page (web checkout); without one it opens the
# in-app Premium screen.
class Promo < ApplicationRecord
  validates :name, :title, :starts_at, :ends_at, presence: true
  validates :cta_url, :image_url, format: { with: %r{\Ahttps://\S+\z}, message: "must be an https:// link" }, allow_blank: true
  validate :ends_after_start

  scope :live, ->(now = Time.current) { where(enabled: true).where(starts_at: ..now).where(ends_at: (now + 0.001)..) }

  # One popup at a time: if offers overlap, the one that ends soonest wins (the most urgent).
  def self.current(now = Time.current) = live(now).order(:ends_at).first

  def live?(now = Time.current) = enabled? && starts_at <= now && ends_at > now

  private

  def ends_after_start
    errors.add(:ends_at, "must be after the start") if starts_at && ends_at && ends_at <= starts_at
  end
end
