# When the nutritionist's sponsored Premium ends for this client (nil = open-ended). Set by the nutritionist so the
# client renews through them.
class AddExpiresAtToCoachLinks < ActiveRecord::Migration[8.1]
  def change
    add_column :coach_links, :expires_at, :datetime
  end
end
