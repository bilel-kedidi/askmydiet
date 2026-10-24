require "tempfile"

module ImageHelpers
  PNG = Base64.decode64("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==")

  def png_upload(bytes: PNG, type: "image/png", name: "meal.png")
    file = Tempfile.new([ "upload", File.extname(name) ])
    file.binmode
    file.write(bytes)
    file.rewind
    Rack::Test::UploadedFile.new(file.path, type, true, original_filename: name)
  end
end

RSpec.configure { |c| c.include ImageHelpers }
