module Api
  module V1
    class RemindersController < BaseController
      before_action :set_reminder, only: %i[show update destroy]

      def index
        render_collection ReminderResource, current_user.reminders.order(:local_time)
      end

      # Called once after onboarding: lunch and dinner photo reminders, only if the user has no meal reminders yet.
      def defaults
        render_collection ReminderResource, Reminder.create_defaults_for!(current_user)
      end

      def show = render_resource(ReminderResource, @reminder)

      def create
        render_resource ReminderResource, current_user.reminders.create!(reminder_params), status: :created
      end

      def update
        @reminder.update!(reminder_params)
        render_resource ReminderResource, @reminder
      end

      def destroy
        @reminder.destroy!
        head :no_content
      end

      private

      def set_reminder = @reminder = current_user.reminders.find(params[:id])

      def reminder_params
        params.expect(reminder: [ :kind, :meal_type, :title, :local_time, :enabled, { days_of_week: [] } ])
      end
    end
  end
end
