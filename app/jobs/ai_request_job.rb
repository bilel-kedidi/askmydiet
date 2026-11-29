# Makes the model call of an AiRequest. Not retried: the user sees the failure and can ask again, and a retry after a
# half-finished recipe batch would save the recipes twice. Errors use the same codes as the in-request endpoints.
class AiRequestJob < ApplicationJob
  queue_as :ai_requests # served with the coach replies (config/queue.yml): a user is waiting on screen

  def perform(request_id, llm: Coach::LlmClient.new)
    request = AiRequest.find_by(id: request_id)
    return unless request&.pending? && !request.stale? # deleted, already answered, or nobody is waiting any more

    I18n.with_locale(request.user.locale) do
      request.kind == "meal_estimate" ? estimate(request, llm) : recipes(request, llm)
    end
  end

  private

  def estimate(request, llm)
    blob = request.input["blob_id"] && ActiveStorage::Blob.find_by(id: request.input["blob_id"])
    image = blob && { data: blob.download, media_type: blob.content_type }
    result = MealEstimator.new(request.user, llm: llm).call(description: request.input["description"], image: image)
    request.succeed!(estimate: result.to_h, photo_signed_id: blob&.signed_id(purpose: :meal_photo, expires_in: 1.day))
  rescue MealEstimator::NotFood => e
    give_up(request, blob, "not_food", e.message, 422)
  rescue MealEstimator::Unavailable => e
    give_up(request, blob, "estimate_unavailable", e.message, 503)
  rescue StandardError => e
    Rails.logger.error("Meal estimate failed: #{e.class}: #{e.message}")
    give_up(request, blob, "estimate_unavailable", "Estimates are unavailable right now. Please enter the calories yourself.", 503)
  end

  def recipes(request, llm)
    result = RecipeCatalog.new(request.user, llm: llm).call(meal_type: request.input["meal_type"])
    request.succeed!(recipe_ids: result.recipes.map(&:id), dropped: result.dropped)
  rescue Coach::RateLimited => e
    request.fail!("rate_limited", "You've reached today's recipe limit.", 429, details: { reason: e.reason, retry_after: e.retry_after, upgrade: e.upgrade })
  rescue RecipeCatalog::Unavailable => e
    code, status = e.message == "no preferences" ? [ "preferences_required", 422 ] : [ "recipes_unavailable", 503 ]
    request.fail!(code, "Recipes aren't available right now.", status)
  rescue StandardError => e
    Rails.logger.error("Recipe catalog failed: #{e.class}: #{e.message}")
    request.fail!("recipes_unavailable", "Recipes are unavailable right now. Please try again later.", 503)
  end

  # The uploaded photo is only kept when there is an estimate to save it with.
  def give_up(request, blob, code, message, status)
    blob&.purge_later
    request.fail!(code, message, status)
  end
end
