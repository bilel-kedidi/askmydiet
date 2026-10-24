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

## AI coach

The Rails API talks to Claude (official `anthropic` gem); the mobile app never sees the API key.

```bash
export ANTHROPIC_API_KEY=sk-ant-...      # required for the coach
bin/rails server
bin/jobs                                 # Solid Queue: reminders, coach check-ins, summaries
```

| Env var | Default | Purpose |
|---|---|---|
| `COACH_MODEL` | `claude-opus-5-5` | Chat model. `claude-sonnet-5-5` is about half the price. |
| `COACH_EFFORT` | `medium` | Reasoning effort (`low`/`medium`/`high`/...). |
| `COACH_SUMMARY_MODEL` | `claude-haiku-5-5` | Folds old messages into a running summary. |
| `COACH_BURST_PER_MINUTE` | 6 | Per-user burst limit. |
| `COACH_DAILY_MESSAGES` | 50 | Per-user messages per local day. |
| `COACH_DAILY_COST_MICROS` | 1500000 | Per-user spend cap per local day ($1.50). |
| `CALORIE_FLOOR` | 1200 | Hard minimum daily calorie target. |

How it works (`app/services/coach/`):

- `Chat` runs one turn: safety screen, persist, Claude call (streamed over SSE) and a server-side tool loop
  (`log_meal`, `log_workout`, `log_weight`, `get_today_summary`, `get_week_summary`, `propose_plan_change`,
  `flag_wellbeing_concern`). Plan changes are only *proposed*; the user accepts them in the app.
- `ContextBuilder` sends a compact snapshot of the user (goal, today, plan, last week, weigh-ins) instead of history.
  The static rules and tool list are prompt-cached; the snapshot goes last.
- `SafetyScreen` catches crisis and disordered-eating language before any model call. Either one switches the user
  to wellbeing mode for 14 days: no tools, no numbers or targets, guidance towards professional help.
- `RateLimiter` + `CoachUsage` track tokens and estimated cost for every call.
- `Checkins` (every 15 min) sends a missed-day message and a Sunday recap as chat messages + push notifications.
- `DELETE /api/v1/coach/conversation` permanently deletes the chat history.
