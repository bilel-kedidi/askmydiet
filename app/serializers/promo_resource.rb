class PromoResource < ApplicationResource
  attributes :id, :title, :body, :badge, :image_url, :plan_label, :price_label, :old_price_label, :cta_label, :cta_url, :starts_at, :ends_at
end
