class PlanChangeProposalResource < ApplicationResource
  attributes :id, :summary, :status
  attribute(:changes) { |p| p.payload }
end
