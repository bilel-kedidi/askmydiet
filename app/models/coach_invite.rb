class CoachInvite < ApplicationRecord
  belongs_to :nutritionist

  scope :pending, -> { where(redeemed_at: nil).where("expires_at > ?", Time.current) }

  before_validation { self.token ||= SecureRandom.base58(24) }

  def pending? = redeemed_at.nil? && expires_at.future?

  # What the QR code encodes: the app's own scheme, so a phone camera opens the app straight on the join screen.
  def link = "coachdiet://join?token=#{token}"

  # The QR code as inline SVG: path data only, built from our own random token.
  def qr_svg = RQRCode::QRCode.new(link).as_svg(module_size: 6, standalone: true, use_path: true, viewbox: true).html_safe

  class Unusable < StandardError
    attr_reader :code

    def initialize(code)
      @code = code
      super(code)
    end
  end

  # Links the user to the nutritionist, or raises Unusable (invalid_invite / nutritionist_full). Row-locked so two
  # phones scanning the same QR cannot both get in.
  def redeem!(user)
    transaction do
      lock!
      raise Unusable, "invalid_invite" unless pending? && nutritionist.active?

      link = CoachLink.find_by(user: user)
      unless link&.nutritionist_id == nutritionist_id
        link&.tap { |l| l.ended_by = "switched" }&.destroy!
        CoachLink.create!(user: user, nutritionist: nutritionist)
      end
      update!(redeemed_at: Time.current)
    rescue ActiveRecord::RecordInvalid
      raise Unusable, "nutritionist_full"
    end
  end
end
