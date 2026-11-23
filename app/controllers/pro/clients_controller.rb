module Pro
  class ClientsController < BaseController
    RANGES = [ 7, 30, 90 ].freeze
    RENEW_MONTHS = [ 1, 3, 6, 12 ].freeze

    def index
      @clients = current_nutritionist.clients.includes(:profile, :coach_link).order(:name, :email).to_a
      ids = @clients.map(&:id)
      @last_meal = MealLog.where(user_id: ids).group(:user_id).maximum(:eaten_on)
      @latest_weight = WeighIn.where(user_id: ids).select("DISTINCT ON (user_id) user_id, weight_kg").order(:user_id, measured_on: :desc).to_h { |w| [ w.user_id, w.weight_kg ] }
      @alerts = ClientAlerts.new(@clients).call
      @invites = current_nutritionist.pending_invites.order(:created_at)
    end

    def show
      @days = RANGES.include?(params[:days].to_i) ? params[:days].to_i : 30
      to = client.today
      range = (to - (@days - 1))..to
      @balance = EnergyBalance.new(client, range).days
      @weights = client.weigh_ins.where(measured_on: range).order(:measured_on)
      @waists = client.waist_measurements.where(measured_on: range).order(:measured_on)
      @profile = client.profile
      @workouts = client.workout_logs.where(performed_on: range).order(:performed_on, :created_at)
      @link = client.coach_link
      logged = @balance.select { |d| d[:balance] }
      @summary = {
        logged_days: logged.size,
        loss_days: logged.count { |d| d[:kind] == "loss" },
        gain_days: logged.count { |d| d[:kind] == "gain" },
        avg_eaten: logged.empty? ? nil : (logged.sum { |d| d[:eaten] } / logged.size.to_f).round,
        avg_balance: logged.empty? ? nil : (logged.sum { |d| d[:balance] } / logged.size.to_f).round
      }
    end

    def day
      @date = Date.iso8601(params[:date])
      @meals = client.meal_logs.where(eaten_on: @date).order(:logged_at)
      @workouts = client.workout_logs.where(performed_on: @date).order(:created_at)
      @water_ml = client.water_logs.where(logged_on: @date).sum(:amount_ml)
      @activity = client.daily_activities.find_by(date: @date)
      @day = EnergyBalance.new(client, @date..@date).days.first
    rescue Date::Error
      redirect_to pro_client_path(client), alert: "Invalid date."
    end

    # The nutritionist decides until when the client's sponsored Premium lasts; the client renews through them.
    def plan
      link = client.coach_link
      zone = ActiveSupport::TimeZone[client.time_zone.to_s] || Time.zone
      if params[:clear].present?
        expires_at = nil
      elsif params[:months].present?
        months = params[:months].to_i
        return redirect_to(pro_client_path(client), alert: "Unknown renewal length.") unless RENEW_MONTHS.include?(months)

        # Extends from the current end date, or from now when it is open-ended or already over.
        base = link.expires_at&.future? ? link.expires_at : Time.current
        expires_at = base + months.months
      else
        date = Date.iso8601(params[:expires_on].to_s)
        return redirect_to(pro_client_path(client), alert: "Pick a date in the future.") if date <= client.today

        expires_at = date.in_time_zone(zone).end_of_day
      end
      link.update!(expires_at: expires_at)
      redirect_to pro_client_path(client), notice: expires_at ? "Premium access set until #{expires_at.in_time_zone(zone).to_date}." : "Premium access is now open-ended."
    rescue Date::Error
      redirect_to pro_client_path(client), alert: "Invalid date."
    end

    def destroy
      link = client.coach_link
      link.ended_by = "nutritionist"
      link.destroy!
      redirect_to pro_root_path, notice: "#{client.name || client.email} was removed from your clients and no longer shares data with you."
    end
  end
end
