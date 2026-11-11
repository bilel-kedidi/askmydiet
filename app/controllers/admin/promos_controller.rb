module Admin
  class PromosController < BaseController
    before_action :set_promo, only: %i[edit update destroy]

    def index
      @promos = Promo.order(starts_at: :desc)
    end

    def new
      @promo = Promo.new(enabled: true, starts_at: Time.current.change(sec: 0), ends_at: 7.days.from_now.change(sec: 0))
    end

    def create
      @promo = Promo.new(promo_params)
      if @promo.save
        redirect_to admin_promos_path, notice: "Promo created."
      else
        render :new, status: :unprocessable_entity
      end
    end

    def edit; end

    def update
      if @promo.update(promo_params)
        redirect_to admin_promos_path, notice: "Saved."
      else
        render :edit, status: :unprocessable_entity
      end
    end

    def destroy
      @promo.destroy!
      redirect_to admin_promos_path, notice: "Deleted."
    end

    private

    def set_promo = @promo = Promo.find(params[:id])

    def promo_params
      params.expect(promo: %i[name title body badge image_url plan_label price_label old_price_label cta_label cta_url starts_at ends_at enabled])
    end
  end
end
