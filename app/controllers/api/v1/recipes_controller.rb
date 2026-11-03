module Api
  module V1
    class RecipesController < BaseController
      before_action :set_recipe, only: %i[show destroy]

      def index
        render_collection RecipeResource, current_user.recipes.order(created_at: :desc).limit(MAX_PAGE)
      end

      def show = render_resource(RecipeResource, @recipe)

      def destroy
        @recipe.destroy!
        head :no_content
      end

      private

      def set_recipe = @recipe = current_user.recipes.find(params[:id])
    end
  end
end
