class Session < ApplicationRecord
  IDLE_LIMIT = 90.days

  belongs_to :user

  scope :active, -> { where(last_used_at: IDLE_LIMIT.ago..) }

  # Returns [session, raw_token]. Only the digest is stored.
  def self.issue_for(user, device_name: nil, ip_address: nil)
    raw = SecureRandom.base58(40)
    session = user.sessions.create!(
      token_digest: digest(raw), device_name: device_name, ip_address: ip_address, last_used_at: Time.current
    )
    [ session, raw ]
  end

  def self.authenticate(raw)
    return if raw.blank?

    session = active.includes(:user).find_by(token_digest: digest(raw))
    session&.touch_last_used!
    session
  end

  def self.digest(raw)
    Digest::SHA256.hexdigest(raw)
  end

  def touch_last_used!
    update_column(:last_used_at, Time.current) if last_used_at < 1.hour.ago
  end
end
