# Coach Diet API

Rails 8 API-only backend (PostgreSQL, UUID keys) for the diet & fitness app.

## Setup

```bash
bundle install
bin/rails db:create db:migrate
bundle exec rspec
bin/rails server
```

## API

Versioned under `/api/v1`. Auth is an opaque bearer token (`Authorization: Bearer <token>`) returned by
`POST /api/v1/auth/signup` and `/auth/login`; only its SHA-256 digest is stored, so tokens are revocable per device.
Errors always look like `{ "error": { "code", "message", "details" } }`.

OpenAPI docs are generated from the request specs (rswag):

```bash
bundle exec rake rswag:specs:swaggerize   # writes swagger/v1/swagger.yaml
```

Browse them at `/api-docs` in development.

## Safety rules enforced in the model layer

- `daily_calorie_target >= CALORIE_FLOOR` (default 1200, env `CALORIE_FLOOR`)
- target weight must keep BMI >= 18.5
- target date may not require losing more than 1 kg/week
- calorie suggestions are clamped to the floor
