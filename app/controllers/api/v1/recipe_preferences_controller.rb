module Api
  module V1
    # What the user eats and can buy, used to generate recipes. Behind the :recipe_catalog flag (404 when it is off).
    class RecipePreferencesController < BaseController
      before_action { render_error("not_found", "Resource not found", status: :not_found) unless Features.enabled?(:recipe_catalog, current_user) }

      def show
        prefs = RecipePreferences.for(current_user)
        render json: { preferences: prefs.to_h, configured: prefs.configured? }
      end

      def update
        profile = current_user.profile or return render_error("profile_required", "Finish your profile first", status: :unprocessable_content)
        prefs = RecipePreferences.parse(params.permit(:country, :diet, :max_minutes, :budget, :household, allergens: [], styles: [], equipment: [], excluded_foods: []))
        profile.update!(recipe_preferences: prefs.to_h)
        render json: { preferences: prefs.to_h, configured: true }
      rescue RecipePreferences::Invalid => e
        render_error("validation_failed", "Check #{e.message}", details: { field: e.message }, status: :unprocessable_content)
      end
    end
  end
end
