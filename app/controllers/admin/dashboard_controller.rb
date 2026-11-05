module Admin
  class DashboardController < BaseController
    def show
      @days = params[:days].to_i.in?([ 7, 30, 90 ]) ? params[:days].to_i : 30
      @report = CoachCostReport.new(days: @days).call
      @users_total = User.count
      @users_premium = User.where(plan: "premium").where("plan_expires_at IS NULL OR plan_expires_at > ?", Time.current).count
      @users_new = User.where(created_at: @days.days.ago..).count
      @meals = MealLog.where(created_at: @days.days.ago..).count
      @cohorts = CohortReport.new.call
    end
  end
end
