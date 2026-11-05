require "csv"

# One nutritionist's invoice for one calendar month. A client is billable when they were linked at any moment of the
# month, even if the nutritionist removed them since: the engagement history keeps the relationship after the link row
# is gone. A client linked twice in a month (leave and rejoin) is billed once. AI cost is shown for information only.
class CoachBilling
  Line = Struct.new(:name, :email, :user_id, :started_at, :ended_at, :ended_by, :days, :ai_cost_usd, keyword_init: true) do
    def active? = ended_at.nil?
  end

  attr_reader :nutritionist, :month

  # month: any date inside the month wanted.
  def initialize(nutritionist, month)
    @nutritionist = nutritionist
    @month = month.to_date.beginning_of_month
  end

  def lines
    @lines ||= begin
      costs = CoachUsage.where(created_at: period).group(:user_id).sum(:cost_micros)
      nutritionist.coach_engagements.during(@month).order(:started_at).group_by { |e| e.user_id || e.user_email }.map do |_, rows|
        last = rows.last
        Line.new(name: last.user_name, email: last.user_email, user_id: last.user_id, started_at: rows.first.started_at, ended_at: last.ended_at,
                 ended_by: last.ended_by, days: rows.sum { |e| days_in_month(e) }, ai_cost_usd: costs.fetch(last.user_id, 0) / CoachCostReport::MICROS)
      end.sort_by { |l| l.email }
    end
  end

  def clients = lines.size
  def fee = nutritionist.client_fee_cents / 100.0
  def total = clients * fee
  def ai_cost = lines.sum(&:ai_cost_usd)

  def to_csv
    CSV.generate do |csv|
      csv << [ "Client", "Email", "Linked from", "Linked until", "Days in month", "Fee (USD)", "AI cost (USD)" ]
      lines.each { |l| csv << [ l.name, l.email, l.started_at.to_date, l.ended_at&.to_date, l.days, format("%.2f", fee), format("%.4f", l.ai_cost_usd) ] }
      csv << [ "Total", "#{clients} clients", nil, nil, nil, format("%.2f", total), format("%.4f", ai_cost) ]
    end
  end

  private

  def period = @month.beginning_of_day..@month.end_of_month.end_of_day

  def days_in_month(engagement)
    from = [ engagement.started_at.to_date, @month ].max
    to = [ engagement.ended_at&.to_date || @month.end_of_month, @month.end_of_month ].min
    (to - from).to_i + 1
  end
end
