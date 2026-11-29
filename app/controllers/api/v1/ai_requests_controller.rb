module Api
  module V1
    # Poll target for a slow AI call started with `background` (see AiRequest).
    class AiRequestsController < BaseController
      def show
        request_record = current_user.ai_requests.find(params[:id])
        render json: payload(request_record)
      end

      private

      def payload(record)
        base = { id: record.id, kind: record.kind, status: record.status }
        # Reported as failed so no one waits forever for a job that died.
        return base.merge(status: "failed", error: { code: "ai_unavailable", message: "This took too long. Please try again.", status: 503 }) if record.stale?
        return base.merge(error: record.error) if record.status == "failed"
        return base if record.pending?

        base.merge(result: result_of(record))
      end

      def result_of(record)
        return record.result unless record.kind == "recipe_batch"

        found = current_user.recipes.with_attached_photo.where(id: record.result["recipe_ids"]).index_by(&:id)
        recipes = record.result["recipe_ids"].filter_map { |id| found[id] }
        { data: recipes.map { |r| RecipeResource.new(r).to_h }, dropped: record.result["dropped"] }
      end
    end
  end
end
