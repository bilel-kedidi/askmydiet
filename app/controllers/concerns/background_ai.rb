# Lets an endpoint that calls the model answer at once, for apps that ask for it with `background`. Without it the call
# is made inside the request, as older app versions expect.
module BackgroundAi
  private

  def background? = ActiveModel::Type::Boolean.new.cast(params[:background]) == true

  # 202 with the id to poll at GET /ai_requests/:id. The block builds the job's input once there is room for it.
  def start_in_background(kind)
    if current_user.ai_requests.waiting.where(kind: kind).count >= AiRequest::MAX_PENDING.fetch(kind)
      return too_many_pending
    end

    record = AiRequest.start!(current_user, kind, yield)
    AiRequestJob.perform_later(record.id)
    render json: { id: record.id, kind: record.kind, status: record.status }, status: :accepted
  rescue AiRequest::TooMany
    too_many_pending
  end

  def too_many_pending
    render_error("request_in_progress", "Your last request is still being worked on", status: :conflict)
  end
end
