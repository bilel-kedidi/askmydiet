# The free trial is once per physical device. Only a digest of the device id is kept, and the row outlives the account
# so that deleting the app/account and signing up with a new email does not restart the trial.
class TrialClaim < ApplicationRecord
  DURATION = 3.days

  validates :device_digest, presence: true, uniqueness: true

  # True when this device had not used its trial yet, and records it. Fails closed: a missing or implausible device id gets no trial.
  def self.claim(device_id)
    id = device_id.to_s.strip
    return false unless id.length.between?(8, 200)

    create!(device_digest: Digest::SHA256.hexdigest(id))
    true
  rescue ActiveRecord::RecordNotUnique, ActiveRecord::RecordInvalid
    false
  end
end
