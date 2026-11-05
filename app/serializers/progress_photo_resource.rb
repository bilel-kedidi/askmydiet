class ProgressPhotoResource < ApplicationResource
  attributes :id, :taken_on, :note
  attribute(:photo_path) { |p| "/api/v1/progress_photos/#{p.id}/photo" }
end
