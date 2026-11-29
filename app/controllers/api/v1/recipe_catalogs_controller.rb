module Api
  module V1
    # POST: generates a batch of recipes for the signed-in user from their saved preferences. Behind the :recipe_catalog flag.
    # With `background` it answers 202 at once and the recipes are read from GET /ai_requests/:id.
    class RecipeCatalogsController < BaseController
      include BackgroundAi

      before_action { render_error("not_found", "Resource not found", status: :not_found) unless Features.enabled?(:recipe_catalog, current_user) }

      def create
        meal_type = params[:meal_type].presence_in(RecipeCatalog::MEAL_TYPES)
        catalog = RecipeCatalog.new(current_user, llm: Coach::LlmClient.new)
        if background?
          catalog.check! # the same refusals as below, before anything is queued
          return start_in_background("recipe_batch") { { meal_type: meal_type }.compact }
        end

        result = catalog.call(meal_type: meal_type)
        render json: %({"data":#{RecipeResource.new(result.recipes).serialize},"dropped":#{result.dropped}}), status: :created
      rescue Coach::RateLimited => e
        response.headers["Retry-After"] = e.retry_after.to_s
        render_error("rate_limited", "You've reached today's recipe limit.", details: { reason: e.reason, retry_after: e.retry_after, upgrade: e.upgrade }, status: :too_many_requests)
      rescue RecipeCatalog::Unavailable => e
        code = e.message == "no preferences" ? "preferences_required" : "recipes_unavailable"
        render_error(code, "Recipes aren't available right now.", status: code == "preferences_required" ? :unprocessable_content : :service_unavailable)
      rescue Anthropic::Errors::APIError, Coach::LlmError => e
        Rails.logger.error("Recipe catalog failed: #{e.class}: #{e.message}")
        render_error("recipes_unavailable", "Recipes are unavailable right now. Please try again later.", status: :service_unavailable)
      end
    end
  end
end
