class MessageResource < ApplicationResource
  attributes :id, :role, :kind, :content, :tool_events, :error_code
  attribute(:status) { |m| m.effective_status }
  attribute(:created_at) { |m| m.created_at.iso8601 }
  attribute(:photo_path) { |m| "/api/v1/coach/messages/#{m.id}/photo" if m.photo? }
  attribute(:proposals) { |m| m.plan_change_proposals.map { |p| PlanChangeProposalResource.new(p).to_h } }
  attribute(:recipes) { |m| m.recipes.map { |r| RecipeResource.new(r).to_h } }
end
