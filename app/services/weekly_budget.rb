# The week as one calorie budget (7 x the daily target), so one big day does not feel like failure. When the week runs
# over, the extra is spread gently over the days left: never more than MAX_CUT a day and never under the calorie floor.
# What does not fit is simply let go; the app never asks anyone to starve a binge back. Computed from the logs on every
# request, nothing is stored and the user's real daily target never changes.
#
# Nil without a calorie target or a meal this week, and for gain goals. In wellbeing mode the budget is shown but there is
# no catch-up plan: eating less on the next days to make up for a big one is the pattern to avoid.
class WeeklyBudget
  TOLERANCE = 100      # kcal over that is just noise
  MAX_CUT_SHARE = 0.15 # of the daily target
  MAX_CUT = 350
  NEAR_TARGET = 150    # with less than this left today, offer light snack ideas

  # Filling, low-calorie ideas for "I'm over but still hungry". The app translates the keys.
  LIGHT_SNACKS = { "herbal_tea" => 0, "cucumber_tomato" => 40, "orange" => 60, "apple" => 80, "yogurt" => 90 }.freeze

  def initialize(user, date: user.today)
    @user = user
    @date = date
    @from = date.beginning_of_week(:monday)
    @to = @from + 6
  end

  def call
    profile = @user.profile
    @target = profile&.daily_calorie_target
    return unless @target && profile.goal_type != "gain"

    @eaten = @user.meal_logs.between(@from, @date).group(:eaten_on).sum(:calories)
    return if @eaten.empty?

    consumed = @eaten.fetch(@date, 0)
    today_over = [ consumed - @target, 0 ].max
    # Net of the earlier days (lighter days pay back heavier ones) plus whatever today is over by.
    excess = (@from...@date).sum { |d| counted(d) - @target } + today_over
    over = excess > TOLERANCE ? excess : 0
    cut, open_days = @user.coach_safety_mode? ? [ 0, [] ] : spread(over, consumed, today_over)
    adjusted = @target - cut

    {
      status: status(today_over, over),
      wellbeing_mode: @user.coach_safety_mode?,
      from: @from, to: @to,
      daily_target: @target,
      weekly_budget: @target * 7,
      eaten_kcal: @eaten.values.sum,
      remaining_kcal: @target * 7 - (@from...@date).sum { |d| counted(d) } - consumed,
      today_over_kcal: today_over,
      week_over_kcal: over,
      adjusted_target: cut.positive? ? adjusted : nil,
      daily_cut: cut,
      plan_days: cut.positive? ? open_days.size : 0,
      recovered_kcal: [ cut * open_days.size, over ].min,
      leftover_kcal: [ over - cut * open_days.size, 0 ].max,
      days: days(adjusted, open_days),
      balance_kcal: balance(consumed, adjusted, open_days),
      light_snacks: @target - consumed < NEAR_TARGET ? LIGHT_SNACKS.map { |key, kcal| { key: key, kcal: kcal } } : []
    }
  end

  private

  # A past day with nothing or very little logged is probably incomplete: count it as on target, not as saved calories.
  def counted(date)
    kcal = @eaten.fetch(date, 0)
    kcal < Profile::CALORIE_FLOOR ? @target : kcal
  end

  def max_cut
    [ [ (@target * MAX_CUT_SHARE).floor, MAX_CUT, @target - Profile::CALORIE_FLOOR ].min, 0 ].max / 10 * 10
  end

  # The cut per day and the days it applies to. Today only takes part while it still fits under the lighter target.
  def spread(over, consumed, today_over)
    first = today_over.positive? ? @date + 1 : @date
    open_days = (first..@to).to_a
    cut = cut_for(over, open_days.size)
    if cut.positive? && open_days.first == @date && consumed > @target - cut
      open_days.shift
      cut = cut_for(over, open_days.size)
    end
    [ cut, open_days ]
  end

  def cut_for(over, count)
    return 0 if over.zero? || count.zero?

    [ (over / (count * 10.0)).ceil * 10, max_cut ].min
  end

  def status(today_over, over)
    return "today_over" if today_over > TOLERANCE

    over.positive? ? "week_over" : "on_track"
  end

  def days(adjusted, open_days)
    (@from..@to).map do |d|
      planned = open_days.include?(d) ? adjusted : @target
      { date: d, target: planned, eaten: d <= @date ? @eaten.fetch(d, 0) : nil }
    end
  end

  # Estimated burn for the whole week minus what the week adds up to if the plan is followed: positive means the week
  # is still a loss week. Nil without enough profile data to estimate the burn.
  def balance(consumed, adjusted, open_days)
    burned = EnergyBalance.new(@user, @from..@to).days.map { |d| d[:burned] }
    return if burned.any?(&:nil?)

    today = if open_days.include?(@date) then [ consumed, adjusted ].max
    else [ consumed, @target ].max
    end
    later = ((@date + 1)..@to).sum { |d| open_days.include?(d) ? adjusted : @target }
    burned.sum - (@from...@date).sum { |d| counted(d) } - today - later
  end
end
