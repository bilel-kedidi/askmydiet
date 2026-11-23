module Admin
  class UsersController < BaseController
    PER_PAGE = 25
    HISTORY_LIMIT = 30
    CONVERSATION_LIMIT = 50
    MESSAGE_LIMIT = 500

    before_action :set_user, except: :index

    def index
      scope = User.order(created_at: :desc)
      if params[:q].present?
        term = "%#{User.sanitize_sql_like(params[:q].strip)}%"
        scope = scope.where("email ILIKE :t OR name ILIKE :t", t: term)
      end
      scope = scope.where(plan: params[:plan]) if params[:plan].in?(PlanLimits::PLANS)
      @page = [ params[:page].to_i, 1 ].max
      @total = scope.count
      @users = scope.offset((@page - 1) * PER_PAGE).limit(PER_PAGE).to_a
      @month_cost = CoachUsage.where(user_id: @users.map(&:id), created_at: Time.current.beginning_of_month..).group(:user_id).sum(:cost_micros)
    end

    def show
      @usage = @user.coach_usages.where(created_at: 30.days.ago..)
      @usage_cost = @usage.sum(:cost_micros) / CoachCostReport::MICROS
      @monthly_cost = CoachUsage.where(user_id: @user.id, created_at: 5.months.ago.beginning_of_month..).group(Arel.sql("DATE_TRUNC('month', created_at)")).sum(:cost_micros)
        .to_h { |m, micros| [ m.to_date, micros / CoachCostReport::MICROS ] }
      @engagements = CoachEngagement.where(user_id: @user.id).includes(:nutritionist).order(started_at: :desc)
      @counts = { meals: @user.meal_logs.count, workouts: @user.workout_logs.count, weigh_ins: @user.weigh_ins.count,
                  sessions: @user.sessions.active.count }
      @calorie_target = @user.profile&.daily_calorie_target
      @days = @user.meal_logs.where(eaten_on: 29.days.ago.to_date..).group(:eaten_on)
        .pluck(:eaten_on, Arel.sql("COUNT(*)"), Arel.sql("SUM(calories)"), Arel.sql("COALESCE(SUM(protein_g), 0)"), Arel.sql("COALESCE(SUM(carbs_g), 0)"), Arel.sql("COALESCE(SUM(fat_g), 0)"))
        .sort_by(&:first).reverse
      @recent_meals = @user.meal_logs.order(logged_at: :desc).limit(HISTORY_LIMIT)
      @weigh_ins = @user.weigh_ins.order(measured_on: :desc).limit(HISTORY_LIMIT)
      @workouts = @user.workout_logs.order(performed_on: :desc).limit(HISTORY_LIMIT)
    end

    # The user's coach conversations, newest first, with their messages in order. Read-only.
    def chat
      @conversations = @user.conversations.order(Arel.sql("last_message_at DESC NULLS LAST, created_at DESC")).limit(CONVERSATION_LIMIT)
      @conversation = params[:conversation_id].present? ? @conversations.find { |c| c.id == params[:conversation_id] } : @conversations.first
      @messages = @conversation ? @conversation.messages.order(:created_at).limit(MESSAGE_LIMIT) : Message.none
    end

    def plan
      plan = params[:plan].to_s
      return redirect_to(admin_user_path(@user), alert: "Unknown plan.") unless PlanLimits::PLANS.include?(plan)

      days = params[:days].presence && Integer(params[:days], exception: false)
      return redirect_to(admin_user_path(@user), alert: "Days must be a number.") if params[:days].present? && !days&.positive?

      @user.apply_entitlement!(plan: plan, expires_at: days&.days&.from_now)
      redirect_to admin_user_path(@user), notice: "Plan set to #{plan}#{" for #{days} days" if days}."
    end

    def confirm_email
      @user.update!(email_confirmed_at: Time.current)
      redirect_to admin_user_path(@user), notice: "Email marked as confirmed."
    end

    def clear_safety_mode
      @user.update!(coach_safety_until: nil)
      redirect_to admin_user_path(@user), notice: "Wellbeing mode cleared."
    end

    def destroy
      return redirect_to(admin_user_path(@user), alert: "You can't delete your own account here.") if @user == current_admin

      @user.destroy!
      redirect_to admin_users_path, notice: "Deleted #{@user.email} and all their data."
    end

    private

    def set_user
      @user = User.find(params[:id])
    end
  end
end
