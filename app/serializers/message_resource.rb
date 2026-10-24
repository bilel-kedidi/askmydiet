class MessageResource < ApplicationResource
  attributes :id, :role, :kind, :content, :tool_events
  attribute(:created_at) { |m| m.created_at.iso8601 }
  attribute(:proposals) { |m| m.plan_change_proposals.map { |p| PlanChangeProposalResource.new(p).to_h } }
end
