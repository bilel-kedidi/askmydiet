class MessageResource < ApplicationResource
  attributes :id, :role, :kind, :content, :tool_events, :error_code
  attribute(:status) { |m| m.effective_status }
  attribute(:created_at) { |m| m.created_at.iso8601 }
  attribute(:proposals) { |m| m.plan_change_proposals.map { |p| PlanChangeProposalResource.new(p).to_h } }
  attribute(:recipes) { |m| m.recipes.map { |r| RecipeResource.new(r).to_h } }
end
