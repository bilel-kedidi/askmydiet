module Admin
  class NutritionistsController < BaseController
    before_action :set_nutritionist, only: %i[show edit update impersonate]
    helper_method :month

    def index
      @nutritionists = Nutritionist.order(:name).to_a
      @billing = @nutritionists.index_with { |n| CoachBilling.new(n, month) }
      @clients_now = CoachLink.group(:nutritionist_id).count
    end

    def show
      @billing = CoachBilling.new(@nutritionist, month)
      @history = @nutritionist.coach_engagements.order(started_at: :desc).limit(200)
      respond_to do |format|
        format.html
        format.csv { send_data @billing.to_csv, filename: "invoice-#{@nutritionist.name.parameterize}-#{month.strftime('%Y-%m')}.csv", type: "text/csv" }
      end
    end

    # Opens the nutritionists' area as this nutritionist, to see exactly what they see or to help them. The admin's own
    # session is kept so one click returns here; the pro pages show a banner while it lasts.
    def impersonate
      session[:pro_id] = @nutritionist.id
      session[:pro_at] = Time.current.to_i
      session[:impersonated_by] = current_admin.id
      Rails.logger.info("[impersonation] admin=#{current_admin.email} started as nutritionist=#{@nutritionist.id} (#{@nutritionist.email})")
      redirect_to pro_root_path
    end

    def new
      @nutritionist = Nutritionist.new(plan: "starter")
    end

    def create
      @nutritionist = Nutritionist.new(nutritionist_params)
      # No password typed: generate one and show it once, so the admin can pass it on.
      generated = @nutritionist.password.blank? && SecureRandom.base58(14)
      @nutritionist.password = generated if generated
      if @nutritionist.save
        notice = "Created #{@nutritionist.email}."
        notice += " Temporary password (shown once): #{generated}" if generated
        redirect_to admin_nutritionist_path(@nutritionist), notice: notice
      else
        render :new, status: :unprocessable_entity
      end
    end

    def edit; end

    def update
      if @nutritionist.update(nutritionist_params)
        redirect_to admin_nutritionist_path(@nutritionist), notice: "Saved."
      else
        render :edit, status: :unprocessable_entity
      end
    end

    private

    def set_nutritionist
      @nutritionist = Nutritionist.find(params[:id])
    end

    def month
      @month ||= Date.strptime(params[:month].to_s, "%Y-%m")
    rescue Date::Error
      @month = Date.current.beginning_of_month
    end

    def nutritionist_params
      attrs = params.expect(nutritionist: %i[name email password plan plan_expires_at client_fee])
      fee = attrs.delete(:client_fee)
      attrs[:client_fee_cents] = (BigDecimal(fee) * 100).round if fee.present? && Float(fee, exception: false)
      attrs
    end
  end
end
