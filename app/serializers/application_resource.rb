class ApplicationResource
  include Alba::Resource

  # BigDecimal would be serialized as a string; the API exposes plain numbers.
  def self.decimals(*names)
    names.each { |name| attribute(name) { |object| object.public_send(name)&.to_f } }
  end
end
