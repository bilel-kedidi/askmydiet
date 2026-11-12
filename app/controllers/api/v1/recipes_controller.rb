module Api
  module V1
    class RecipesController < BaseController
      before_action :set_recipe, only: %i[show destroy]

      def index
        scope = current_user.recipes
        scope = scope.where(source: params[:source]) if %w[coach catalog].include?(params[:source])
        render_collection RecipeResource, scope.with_attached_photo.order(created_at: :desc).limit(MAX_PAGE)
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
