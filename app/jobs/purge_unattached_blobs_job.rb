# Estimate uploads that were never saved as a meal (user backed out, re-estimated, ...).
class PurgeUnattachedBlobsJob < ApplicationJob
  queue_as :default

  def perform
    AiRequest.where(created_at: ..AiRequest::KEEP_FOR.ago).delete_all # finished or abandoned background AI calls
    ActiveStorage::Blob.unattached.where(created_at: ..2.days.ago).find_each(&:purge_later)
  end
end
