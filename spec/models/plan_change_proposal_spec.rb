require "rails_helper"

RSpec.describe PlanChangeProposal do
  let(:user) { create(:user) }
  let!(:item) { create(:plan_item, user: user, title: "Run", kind: "workout", target_duration_min: 40) }

  def proposal(changes) = user.plan_change_proposals.create!(summary: "s", payload: changes)

  it "applies add/update/remove/set_calorie_target atomically on accept" do
    p = proposal([
      { "action" => "update", "plan_item_id" => item.id, "fields" => { "target_duration_min" => 20 } },
      { "action" => "add", "fields" => { "kind" => "meal", "title" => "Snack", "days_of_week" => [ 1 ] } },
      { "action" => "set_calorie_target", "calories" => 1900 }
    ])
    p.accept!

    expect(item.reload.target_duration_min).to eq(20)
    expect(user.plan_items.find_by(title: "Snack")).to be_present
    expect(user.profile.reload.daily_calorie_target).to eq(1900)
    expect(p.reload.status).to eq("accepted")
  end

  it "removes items" do
    proposal([ { "action" => "remove", "plan_item_id" => item.id } ]).accept!
    expect(PlanItem.exists?(item.id)).to be(false)
  end

  it "does nothing on reject and can't be decided twice" do
    p = proposal([ { "action" => "remove", "plan_item_id" => item.id } ])
    p.reject!
    expect(PlanItem.exists?(item.id)).to be(true)
    expect { p.accept! }.to raise_error(ActiveRecord::RecordInvalid)
  end

  it "re-validates on accept so a stale proposal can't bypass the floor" do
    p = proposal([ { "action" => "set_calorie_target", "calories" => 1500 } ])
    p.update_column(:payload, [ { "action" => "set_calorie_target", "calories" => 900 } ])
    expect { p.accept! }.to raise_error(ActiveRecord::RecordInvalid)
    expect(user.profile.reload.daily_calorie_target).to be_nil
  end
end
