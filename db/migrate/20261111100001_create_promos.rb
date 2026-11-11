class CreatePromos < ActiveRecord::Migration[8.1]
  def change
    create_table :promos, id: :uuid do |t|
      t.string :name, null: false          # internal label, e.g. "Black Friday 2026"
      t.string :title, null: false         # shown in the popup
      t.text :body
      t.string :badge                      # e.g. "-50%"
      t.string :cta_label
      t.string :cta_url                    # blank = open the in-app Premium screen
      t.datetime :starts_at, null: false
      t.datetime :ends_at, null: false
      t.boolean :enabled, null: false, default: true

      t.timestamps
    end
    add_index :promos, [ :enabled, :starts_at, :ends_at ]
  end
end
