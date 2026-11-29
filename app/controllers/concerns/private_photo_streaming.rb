# Streams a private photo to its owner (the caller has already looked the record up through current_user; there are no
# public or signed URLs). The phone keeps its copy, and when it asks again with the ETag it gets a 304 without the file
# being fetched from storage at all.
module PrivatePhotoStreaming
  # A URL that can only ever show one picture: the app may keep it this long without asking.
  UNCHANGING_PHOTO = 30.days
  # A URL whose picture can be replaced.
  CHANGEABLE_PHOTO = 1.hour

  private

  # The block returns the bytes; by default the stored file.
  def send_private_photo(photo, keep:, variant: nil)
    expires_in keep, public: false
    return unless stale?(etag: [ photo.blob.checksum, variant ], template: false)

    bytes = block_given? ? yield : photo.download
    send_data bytes, type: photo.content_type, disposition: "inline"
  end
end
