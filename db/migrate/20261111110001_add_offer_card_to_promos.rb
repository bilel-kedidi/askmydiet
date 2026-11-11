class AddOfferCardToPromos < ActiveRecord::Migration[8.1]
  def change
    add_column :promos, :image_url, :string      # header illustration (https)
    add_column :promos, :plan_label, :string     # e.g. "12 months"
    add_column :promos, :price_label, :string    # e.g. "0.58 €/week"
    add_column :promos, :old_price_label, :string # struck through, e.g. "2.99 €/week"
  end
end
