module Api
  module V1
    class BaseController < ApplicationController
      include ActionController::HttpAuthentication::Token::ControllerMethods

      MAX_PAGE = 200

      before_action :authenticate!
      around_action :use_locale

      rescue_from ActiveRecord::RecordNotFound do
        render_error("not_found", "Resource not found", status: :not_found)
      end
      rescue_from ActiveRecord::RecordInvalid do |e|
        render_error("validation_failed", "Validation failed", details: e.record.errors.to_hash, status: :unprocessable_content)
      end
      rescue_from ActionController::ParameterMissing do |e|
        render_error("bad_request", e.message, status: :bad_request)
      end
      rescue_from Date::Error do
        render_error("bad_request", "Invalid date", status: :bad_request)
      end

      private

      # Server-written texts (goal advice, tool summaries) follow the signed-in user's language, or the app's
      # Accept-Language header before sign-in. Anything else is English.
      def use_locale(&)
        I18n.with_locale(requested_locale, &)
      end

      def requested_locale
        candidate = Current.user&.locale || request.headers["Accept-Language"].to_s.split(",").first.to_s.split(/[-;_]/).first.to_s.downcase
        User::LOCALES.include?(candidate) ? candidate : "en"
      end

      def current_user = Current.user

      def authenticate!
        session = authenticate_with_http_token { |token, _| Session.authenticate(token) }
        return render_error("unauthorized", "Invalid or missing token", status: :unauthorized) unless session

        Current.session = session
      end

      def render_error(code, message, details: nil, status: :unprocessable_content)
        render json: { error: { code: code, message: message, details: details } }, status: status
      end

      def render_resource(resource_class, object, status: :ok)
        render json: resource_class.new(object).serialize, status: status
      end

      def render_collection(resource_class, scope)
        render json: %({"data":#{resource_class.new(scope).serialize}})
      end

      # Date-range filter shared by log endpoints; defaults to the last 30 days.
      def date_range
        to = params[:to] ? Date.iso8601(params[:to]) : current_user.today
        from = params[:from] ? Date.iso8601(params[:from]) : to - 30
        from..to
      end
    end
  end
end
