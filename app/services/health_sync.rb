# Applies a batch of records read from Apple Health / Health Connect. Idempotent: re-sending the same batch changes
# nothing. Manual entries are never overwritten, and invalid items are reported, not fatal.
class HealthSync
  MAX_ITEMS = 500
  MAX_AGE_DAYS = 400
  Counts = Struct.new(:created, :updated, :skipped, :invalid, keyword_init: true)
  Result = Struct.new(:weights, :workouts, :activity, :errors, keyword_init: true)

  class TooLarge < StandardError; end

  def initialize(user, now: Time.current)
    @user = user
    @source = user.health_source
    @now = now
    @errors = []
  end

  def call(weights: [], workouts: [], activity: [])
    raise TooLarge, "At most #{MAX_ITEMS} items per list" if [ weights, workouts, activity ].any? { |list| list.size > MAX_ITEMS }

    # The app can send two batches at once (launch + foreground, retries). Every list is find-then-insert, so syncs of
    # the same user run one at a time. NO KEY UPDATE leaves other writes that merely reference the user unblocked.
    @user.with_lock("FOR NO KEY UPDATE") do
      result = Result.new(weights: sync_weights(weights), workouts: sync_workouts(workouts), activity: sync_activity(activity), errors: @errors.first(10))
      @user.update_column(:health_last_synced_at, @now)
      result
    end
  end

  private

  def counts = Counts.new(created: 0, updated: 0, skipped: 0, invalid: 0)

  def sync_weights(items)
    c = counts
    items.each_with_index do |item, i|
      time = parse_time(item[:measured_at], "weights", i) or (c.invalid += 1; next)
      date = local_date(time)
      existing = @user.weigh_ins.find_by(source: @source, external_id: item[:external_id].to_s)
      same_day = @user.weigh_ins.find_by(measured_on: date)

      if existing
        changed = existing.weight_kg.to_f != item[:weight_kg].to_f
        changed ? (save(existing, c, "weights", i, weight_kg: item[:weight_kg], measured_at: time) && c.updated += 1) : c.skipped += 1
      elsif same_day&.source == "manual"
        c.skipped += 1 # manual wins
      elsif same_day && same_day.measured_at && same_day.measured_at >= time
        c.skipped += 1 # keep the later measurement of the day
      elsif same_day
        save(same_day, c, "weights", i, weight_kg: item[:weight_kg], measured_at: time, source: @source, external_id: item[:external_id].to_s) && c.updated += 1
      else
        record = @user.weigh_ins.new(measured_on: date, weight_kg: item[:weight_kg], measured_at: time, source: @source,
                                     external_id: item[:external_id].to_s, exported_at: @now) # never write it back to Health
        record.save ? c.created += 1 : invalid(c, "weights", i, record)
      end
    end
    c
  end

  def sync_workouts(items)
    c = counts
    items.each_with_index do |item, i|
      time = parse_time(item[:started_at], "workouts", i) or (c.invalid += 1; next)
      date = local_date(time)
      type = item[:workout_type].to_s.strip.presence
      existing = @user.workout_logs.find_by(source: @source, external_id: item[:external_id].to_s)

      if existing
        changed = existing.duration_min != item[:duration_min] || existing.calories_burned != item[:calories_burned]
        changed ? (save(existing, c, "workouts", i, duration_min: item[:duration_min], calories_burned: item[:calories_burned]) && c.updated += 1) : c.skipped += 1
      elsif type && manual_duplicate?(date, type)
        c.skipped += 1 # the user already logged this workout by hand
      else
        record = @user.workout_logs.new(performed_on: date, started_at: time, workout_type: type, duration_min: item[:duration_min],
                                        calories_burned: item[:calories_burned], status: "done", source: @source, external_id: item[:external_id].to_s)
        record.save ? c.created += 1 : invalid(c, "workouts", i, record)
      end
    end
    c
  end

  def sync_activity(items)
    c = counts
    items.each_with_index do |item, i|
      date = Date.iso8601(item[:date].to_s) rescue nil
      next(c.invalid += 1; @errors << "activity[#{i}]: invalid date") unless date && in_range?(date)

      record = @user.daily_activities.find_or_initialize_by(date: date)
      was_new = record.new_record?
      before = [ record.steps, record.active_kcal ]
      record.assign_attributes(steps: item[:steps].to_i, active_kcal: item[:active_kcal]&.to_i, source: @source)
      if record.save
        was_new ? c.created += 1 : (before == [ record.steps, record.active_kcal ] ? c.skipped += 1 : c.updated += 1)
      else
        invalid(c, "activity", i, record)
      end
    end
    c
  end

  # Same day and same kind of workout already logged manually.
  def manual_duplicate?(date, type)
    @user.workout_logs.where(performed_on: date, source: "manual").where("LOWER(workout_type) = ?", type.downcase).exists?
  end

  def save(record, counts, list, index, **attrs)
    return true if record.update(attrs)

    invalid(counts, list, index, record)
    false
  end

  def invalid(counts, list, index, record)
    counts.invalid += 1
    @errors << "#{list}[#{index}]: #{record.errors.full_messages.to_sentence}"
    false
  end

  def parse_time(value, list, index)
    time = Time.iso8601(value.to_s)
    return time if in_range?(time.to_date) && time <= @now + 1.day

    @errors << "#{list}[#{index}]: date out of range"
    nil
  rescue ArgumentError
    @errors << "#{list}[#{index}]: invalid timestamp"
    nil
  end

  def in_range?(date) = date >= (@now - MAX_AGE_DAYS.days).to_date && date <= (@now + 1.day).to_date

  def local_date(time) = time.in_time_zone(ActiveSupport::TimeZone[@user.time_zone] || ActiveSupport::TimeZone["UTC"]).to_date
end
