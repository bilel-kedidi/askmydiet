# AskMyDiet API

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
| `COACH_MODEL` | `claude-sonnet-5-5` | Chat model (premium). `claude-opus-5-5` is about twice the price. |
| `COACH_EFFORT` | `medium` | Reasoning effort (`low`/`medium`/`high`/...). |
| `COACH_SUMMARY_MODEL` | `claude-haiku-5-5` | Folds old messages into a running summary. |
| `COACH_BURST_PER_MINUTE` | 6 | Per-user burst limit. |
| `COACH_DAILY_MESSAGES` | 50 | Per-user messages per local day. |
| `COACH_DAILY_COST_MICROS` | 1500000 | Per-user spend cap per local day ($1.50). |
| `CALORIE_FLOOR` | 1200 | Hard minimum daily calorie target. |

How it works (`app/services/coach/`):

- `Chat` runs one turn: safety screen, persist, Claude call (streamed) and a server-side tool loop
  (`log_meal`, `log_workout`, `log_weight`, `get_today_summary`, `get_week_summary`, `propose_plan_change`,
  `flag_wellbeing_concern`). Plan changes are only *proposed*; the user accepts them in the app.
- `ContextBuilder` sends a compact snapshot of the user (goal, today, plan, last week, weigh-ins) instead of history.
  The static rules and tool list are prompt-cached; the snapshot goes last.
- `SafetyScreen` catches crisis and disordered-eating language before any model call. Either one switches the user
  to wellbeing mode for 14 days: no tools, no numbers or targets, guidance towards professional help.
- `RateLimiter` + `CoachUsage` track tokens and estimated cost for every call.
- `Checkins` (every 15 min) sends a missed-day message and a Sunday recap as chat messages + push notifications.
- `DELETE /api/v1/coach/conversation` permanently deletes the chat history.

## Onboarding, meal photos and water

- **Onboarding** is five steps (about you, goal, activity, pace, plan). `POST /api/v1/profile/goal_preview` computes the
  suggested target weight (BMI about 22.5, max 15% of body weight for a first goal, never below BMI 18.5) and, per pace,
  the daily calories and target date. It saves nothing; the app saves the chosen plan with `PATCH /profile`.
- **Email** is confirmed softly: a link (`askmydiet://confirm-email?token=...`) is sent at signup and the app works
  meanwhile, with a banner on Today.
- **Meal estimates:** `POST /api/v1/meal_estimates` takes a photo and/or a description and returns an editable estimate
  (`MEAL_ESTIMATE_MODEL`, default `claude-sonnet-5-5`). Photos are validated by content, stored privately
  (Active Storage; set `AWS_S3_BUCKET`/`AWS_REGION` for a private S3 bucket in production) and are only ever served to
  their owner by `GET /api/v1/meal_logs/:id/photo`. Active Storage's public routes are disabled.
- **Water:** `/api/v1/water_logs`; the daily target defaults to about 35 ml per kg and can be overridden on the profile.

| Env var | Default | Purpose |
|---|---|---|
| `MEAL_ESTIMATE_MODEL` | `claude-sonnet-5-5` | Model used for calorie estimates |
| `MEAL_ESTIMATES_PER_DAY` | 30 | Per-user estimates per local day |
| `MEAL_ESTIMATE_BURST_PER_MINUTE` | 6 | Per-user burst limit |

## Goal types

A profile has a `goal_type`: `lose`, `maintain` or `gain` (`POST /profile/goal_preview` takes it and plans accordingly).

| | Lose | Maintain | Gain |
|---|---|---|---|
| Target | below current weight, BMI >= 18.5 | current weight | above current weight, BMI <= 25 |
| Paces (kg/week) | 0.25, 0.5 (recommended), 0.75, 1.0 | none | 0.1, 0.25 (recommended), 0.5 |
| Daily calories | maintenance minus deficit, never below `CALORIE_FLOOR` | maintenance | maintenance plus surplus |
| Not recommended when | BMI below 18.5 | n/a | BMI 25 or above |

Maintenance is Mifflin-St Jeor x activity. The same limits are enforced by `Profile` validations, so they hold for
direct API calls and for coach-proposed plan changes. The coach is told the goal type and coaches toward it.

## Plans (free / premium)

`users.plan` is `free` or `premium`, with an optional `plan_expires_at` (a lapsed premium falls back to free on its own).
Limits per plan live in `PlanLimits` and are enforced by `Coach::RateLimiter`; every limit is an env var.

| | Free | Premium |
|---|---|---|
| Coach messages / day | 3 (`FREE_COACH_MESSAGES_PER_DAY`) | 50 (`COACH_DAILY_MESSAGES`) |
| Calorie estimates / day | 1 (`FREE_MEAL_ESTIMATES_PER_DAY`) | 30 (`MEAL_ESTIMATES_PER_DAY`) |
| Daily AI spend cap | $0.30 (`FREE_DAILY_COST_MICROS`) | $1.50 (`COACH_DAILY_COST_MICROS`) |
| Coach model | `claude-haiku-5-5` (`FREE_COACH_MODEL`) | `claude-sonnet-5-5` (`COACH_MODEL`) |
| Calorie-estimate model | `claude-haiku-5-5` (`FREE_MEAL_ESTIMATE_MODEL`) | `claude-sonnet-5-5` (`MEAL_ESTIMATE_MODEL`) |
| Coach check-ins | template text, no model call | written by the model |

Everything else (logging, plan, water, weight, reminders, the safety features) is free. A 429 includes
`details.upgrade: true` when moving to premium would lift the limit that was hit. `GET /api/v1/subscription` returns the
plan, limits and today's usage.

The plan can only be changed on the server: `User#apply_entitlement!(plan:, expires_at:)`. For now use
`rake "plan:set[someone@example.com,premium,30]"` (days optional). A RevenueCat webhook will call the same method later;
the paywall screen in the app is a stub until purchases are connected.

### Subscriptions (RevenueCat)

The stores take the payment, RevenueCat sits between them and us, and **only the server decides who is premium**.

```
App (react-native-purchases) --buys--> App Store / Google Play
                                   RevenueCat --webhook--> POST /api/v1/webhooks/revenuecat --> User#apply_entitlement!
App --GET /api/v1/subscription--> plan, limits, ads (what the app shows)
```

Server: `REVENUECAT_WEBHOOK_AUTH` is the shared secret (set the same string as the "Authorization header value" of the webhook in the
RevenueCat dashboard; with it unset every call is rejected). `RevenueCatEvent` grants premium until the store's expiry on purchase,
renewal, product change and uncancellation; keeps it after a cancellation or billing issue until the paid period ends; revokes
on expiration. Duplicate and out-of-order events are ignored (`users.plan_event_at`). `REVENUECAT_ENTITLEMENT` defaults to `premium`.
`rake "plan:set[email,premium,30]"` still grants a plan by hand for testing.

App: set `EXPO_PUBLIC_REVENUECAT_IOS_KEY` / `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` (public SDK keys, per build profile in `eas.json`
`env`). Without a key the paywall says purchases aren't available. The user is identified to RevenueCat by their server id
(`PurchasesBridge`). After a purchase the paywall polls `/subscription` until the webhook has arrived. Needs a development
build (not Expo Go) with `react-native-purchases`.

Setup checklist:
1. App Store Connect: sign the Paid Apps agreement, create a subscription group with `premium_weekly`, `premium_monthly` and `premium_yearly` (add a 7-day free trial offer if wanted). Play Console: upload a build to a testing track first, then create the subscription with the same three base plans.
2. RevenueCat: add the iOS and Android apps with their store credentials, import the products, create the entitlement `premium`, attach both products, create a default Offering with annual, monthly and weekly packages, in that order (the paywall preselects the first one and tags the annual one "Best value").
3. RevenueCat webhook: URL `https://api.askmydiet.com/api/v1/webhooks/revenuecat`, Authorization header = `REVENUECAT_WEBHOOK_AUTH`.
4. Put the SDK keys in `eas.json`, build, and test with sandbox accounts (Apple sandbox tester, Google licence tester).
5. Required by the stores: the paywall states price, renewal and cancellation terms and has Restore purchases; add links to your Privacy Policy and Terms before submitting.

### Ads (free plan)

Free users see ads, premium users do not. The server decides: `GET /api/v1/subscription` returns `ads_enabled`, which is false for
premium, while a user is in wellbeing mode, and everywhere when `ADS_ENABLED=false`. In the app, `AdSlot` renders only
when `ads_enabled` is true and only on calm screens (Today, Meals and Weight, at the bottom). Never in the coach chat,
onboarding, forms or the paywall.

No ad network is connected yet: development builds show a labelled placeholder and release builds show nothing.
When connecting AdMob (requires a development build, not Expo Go), also:
- request non-personalised ads and send no keywords (`AD_REQUEST_OPTIONS`); never pass weight, goals, meals or coach text,
- show the consent form (UMP for GDPR, App Tracking Transparency on iOS) before the first ad request,
- in the AdMob console block sensitive categories: dieting and weight loss, supplements, cosmetic surgery, dating, gambling.

### Running on a local model (Ollama)

Any model setting can point at a local [Ollama](https://ollama.com) server by prefixing the name with `ollama:`. Chat, tools,
calorie estimates and summaries all go through the same interface (`Coach::LlmClient` routes by prefix), so switching is config only:

```bash
ollama pull gemma4
export FREE_COACH_MODEL=ollama:gemma4:latest            # free plan chat (premium keeps COACH_MODEL, e.g. Claude)
export FREE_MEAL_ESTIMATE_MODEL=ollama:gemma4:latest    # free plan estimates (premium: MEAL_ESTIMATE_MODEL)
export COACH_SUMMARY_MODEL=ollama:gemma4:latest         # summaries
# For all-local development set COACH_MODEL and MEAL_ESTIMATE_MODEL to ollama:... too.
rake "coach:check_model[ollama:gemma4:latest]"     # plain reply, tool calling, schema JSON, wellbeing rule
```

| Env var | Default | Purpose |
|---|---|---|
| `OLLAMA_HOST` | `http://localhost:11434` | Where Ollama runs. |
| `OLLAMA_NUM_CTX` | 8192 | Context window (Ollama's own default is too small for the coach prompt). |
| `OLLAMA_KEEP_ALIVE` | `30m` | How long the model stays loaded. |
| `OLLAMA_THINK` | unset | `true`/`false` forces thinking; by default it is off for thinking-capable models (about 16s -> 1s per reply). |

Things to know before using it for real users:
- Local calls are recorded in the cost report with **$0** cost (tokens are still counted). There is no prompt caching.
- Photo estimates need a **vision-capable** model. A text-only model will ignore the image.
- The safety behaviour (no numbers in wellbeing mode, no unsafe targets) depends on the model following the prompt.
  Server-side guards (calorie floor, safety screen) still apply, but run `coach:check_model` on any model you choose, and prefer
  keeping paying users on Claude.
- If Ollama is down, chat replies are marked failed and estimates answer 503 `estimate_unavailable`; nothing else breaks.
- Production on a small server won't run a useful model; use a separate GPU machine via `OLLAMA_HOST` (keep it private, Ollama has no auth).

### Replies run in a background job

`POST /api/v1/coach/conversation/messages` returns **202** within milliseconds with the saved message and a `reply` placeholder
(`status: "streaming"`); `CoachReplyJob` runs the turn (`Coach::Chat#respond`) and writes the growing text and tool actions into
the placeholder, and the app polls `GET /api/v1/coach/messages/:id` until `status` is `complete` or `failed`. This keeps Puma
threads (3 by default) free instead of tying one up for the whole model call.

- One reply at a time per conversation (`limits_concurrency`); a second message gets 409 `reply_in_progress`.
- Not retried on failure (a tool may already have logged a meal): the reply is marked `failed` and the user resends.
- A reply that has been silent for 90 seconds is reported as `failed` (worker died), so no client polls forever.
- **Production needs a job worker:** run `bin/jobs` (Solid Queue) as its own process (`deploy/systemd/askmydiet-jobs.service`). Puma only enqueues jobs; it never runs them.
  In development, jobs run in-process.

### Prompt caching

The coach marks its static rules and tool list with `cache_control` (about 1,600 tokens, above the 512-token minimum of the Claude 5.5 models) and puts the
changing context after it. The cost report shows the **prompt cache hit rate** per plan so you can confirm it works with real traffic. The estimator's prompt is
too short to cache and is one-shot, so it isn't.

### Measured cost per plan

Every model call records its plan, model, tokens and cost. See what each plan really costs:

```bash
bin/rails "coach:cost_report[30]"                       # last 30 days
PRICE_MONTHLY=9.99 STORE_FEE=0.15 bin/rails "coach:cost_report[30]"   # model your price
```

It prints, per plan: users, calls, total, average / p90 / max per user, a 30-day projection per user and cost per active
user-day; plus cost by purpose (chat, estimates, summaries, check-ins) and by model, and the economics at your assumed price:
the premium margin per subscriber and how many free users one subscriber can carry. The free-plan models default to Haiku
and have not been quality-tested with real calls: compare a few conversations and photos before launch, and flip
`FREE_COACH_MODEL` / `FREE_MEAL_ESTIMATE_MODEL` to Sonnet if Haiku isn't good enough.

## Languages

English, French, Ukrainian, German, Spanish, Italian and Turkish (`User::LOCALES`), detected automatically.

- **App:** the UI language is the phone's (`mobile/src/i18n`, one folder per language under `locales/`; `en` is the source and a
  test fails if another language lacks a key or changes a `{{placeholder}}`). Add a language by copying `en/`, adding it to
  `LANGUAGES` in `src/i18n/index.ts` and to `User::LOCALES`. At signup (and whenever it changes) the app sends the device
  language, stored as `users.locale`; the API client also sends `Accept-Language`.
- **Coach:** replies in the language of the user's latest message; the preferred language (`users.locale`) is in the context for
  when it can't tell. The crisis reply, fallback reply and check-in fallbacks are translated (`Coach::Texts`).
- **Safety:** `Coach::SafetyScreen` has crisis and disordered-eating patterns for every supported language (`match` also returns
  the language, so the crisis reply comes in the right one). The model's `flag_wellbeing_concern` tool covers other languages
  and subtler cases. **Have a native speaker review the patterns and the crisis texts before launch**: they are the most
  important strings in the app, and the helplines named (France 3114, Germany Telefonseelsorge, Spain 024) should be checked
  against current listings.
- **Server texts** (goal advice, coach tool summaries, reminder notifications) are in `config/locales/server.<lang>.yml` and follow
  the signed-in user's language; validation messages come from `rails-i18n`. Error codes from the API are translated in the app
  (`apiErrors`), so server error messages themselves stay English.
- **Estimates:** the meal estimator is asked to name items in the user's language.

## Production exposure

Serving at `https://api.askmydiet.com` (TLS terminated by the reverse proxy; `force_ssl` and `assume_ssl` are on).

- **Hosts (three names, two apps):**
  - `api.askmydiet.com`: the JSON API the phone app uses. `app.askmydiet.com`: the web pages (nutritionists' area `/pro`, owner back office `/admin`).
    Both point at the same Rails server; `HostSplit` (`lib/host_split.rb`) makes each host serve only its own paths (the other's are 404) and `/` on the
    web host go to `/pro`. Change the names with `API_HOST` / `WEB_HOST`.
  - `www.askmydiet.com` (and `askmydiet.com`): the marketing and legal site, a separate static site in `website/` (see its README). It is not part of Rails.
  - `config.hosts` allows `APP_HOSTS` (comma separated, default both Rails hosts); `/up` is exempt for health checks.
  Mails link to the first host.
- **Throttles** (`config/initializers/rack_attack.rb`, 429 JSON with `Retry-After`): 300 requests / 5 min
  (`THROTTLE_OVERALL_PER_5_MIN`) per signed-in token, or per client IP when signed out. Polls (coach replies and background
  AI requests) are counted apart, 1200 per token (`THROTTLE_COACH_POLL_PER_5_MIN`). One IP is capped at 3000 / 5 min in total
  (`THROTTLE_IP_CEILING_PER_5_MIN`). Google sign-ins: 20 / 5 min per IP (`THROTTLE_LOGIN_PER_5_MIN`).
  Coach and estimate limits per user stay in `Coach::RateLimiter`.
- **Client IP:** the proxy must set `X-Forwarded-For` (and be the only way in), otherwise every user shares one IP and the
  overall limit trips for everyone. Check with a request log (`request_id` line shows `remote_ip`) after deploying.
- **Mobile:** the `production` EAS profile sets `EXPO_PUBLIC_API_URL=https://api.askmydiet.com`. `development` and `preview`
  keep using your local/staging URL.
- Swagger UI (`/api-docs`) is not served in production. Still needed on the server: `RAILS_MASTER_KEY`, `DATABASE_URL`,
  `ANTHROPIC_API_KEY`, a job worker (`bin/jobs`, a separate service), and S3 for photos if the disk isn't persistent.

## App updates

Two mechanisms, for two kinds of change.

**Store releases (native changes).** `GET /api/v1/app_version?platform=ios|android` is public and returns `min_supported`,
`latest` and `store_url`. The app asks at launch and whenever it returns to the foreground (`mobile/src/updates/`):
below `min_supported` it shows a blocking "Please update" screen; below `latest` a dismissible banner. A failed check never
blocks anyone. Set the versions without a deploy:

| Env var (per platform: `_IOS` / `_ANDROID`) | Default | Purpose |
|---|---|---|
| `APP_MIN_VERSION_*` | `1.0.0` | Oldest build still allowed. Raise it only after the new build is live in the store and after any API change an old build can't handle. |
| `APP_LATEST_VERSION_*` | `1.0.0` | Newest build in the store (drives the banner). |
| `APP_STORE_URL_*` | Play listing / placeholder App Store id | Where the button goes. **Set the real App Store URL before release.** |

**Over-the-air (JS-only fixes) with EAS Update.** `expo-updates` is configured with `runtimeVersion: appVersion`, so an update
only reaches builds with the same `version` in `app.json`; bump `version` whenever native code or dependencies change.
Each build profile has a channel (`development`, `preview`, `production`). The app checks on launch, downloads in the
background and shows an "Update ready - Restart" banner (otherwise it applies on the next launch).

```bash
cd mobile
eas update --channel production --message "Fix meal list"    # JS/assets only
eas build --profile production --platform all               # needed for native changes, then raise APP_LATEST_VERSION_*
```

Use OTA for fixes only; changing what the app does needs a store release (App Store guideline 3.3.2). Test a new update on
`preview` first. A bad update is undone by publishing the previous one again (`eas update:republish`).

## Health sync (Apple Health / Health Connect)

Server side is built; the app side needs a development build (see the checklist). The Google Fit APIs are being retired, so
Android uses Health Connect.

- The app reads steps, workouts and weight from the platform store **on the device** (after the user grants permission) and
  `POST`s batches to `/api/v1/health/sync`; it writes weights the user entered by hand back to the platform
  (`GET /health/pending_exports`, then `POST /health/exported`). The server never calls Apple or Google.
- Records carry a `source` and `external_id`. Re-sending a batch changes nothing; manual entries are never overwritten
  (a manual weigh-in beats a synced one on the same day; a manual workout of the same type that day prevents a duplicate);
  synced weights are never exported back.
- Disconnecting (`DELETE /health/connection`) deletes everything synced; manual data stays. Account deletion removes it too.
- **Calorie target:** steps and workouts are shown, and never change the target on their own. Once a month,
  `GET /health/activity_suggestion` may offer to move the activity level one step (keeping the same deficit or surplus, never
  below the calorie floor, never in wellbeing mode); the user confirms it and the app saves it with `PATCH /profile`.
- **Privacy:** ads are off for connected users (Apple's rule: health data must not be used for advertising); the AI coach sees
  activity only after the user opts in (`PATCH /health`), and it is sent to the AI provider, so say so in the privacy policy.

App side:
- **Done (Android):** `HealthProvider` interface (`mobile/src/health/types.ts`), the Health Connect adapter, sync (reads the last
  30 days, then from 3 days before the last sync; uploads in batches; writes manual weigh-ins back), a connect screen
  (Settings > Health data), steps on Today, the monthly activity suggestion card, and a sync whenever the app opens
  (at most every 15 minutes). Unit-tested with a fake Health Connect module; **not yet run on a device**.
- **Development build required:** `eas login`, `eas init`, then `eas build --profile development --platform android`
  and install the APK. Use `npm run start:go` if you want Expo Go for non-health work.
- **Google Play:** Health apps declaration (steps, exercise sessions, active calories, weight read; weight write) and a privacy
  policy matching the one linked from Health Connect. Approval can take about 7 days plus another 5-7 business days
  before access works.
- **iOS (Apple Health):** `@kingstinct/react-native-healthkit` adapter behind the same interface; the Expo plugin adds the HealthKit
  entitlement and usage strings (background delivery is off: we sync on app open). HealthKit never reveals whether *read* access was
  granted, so a denied type just reads as empty and the connect screen says where to check. Also unit-tested, not yet run on a device.
  Needs an Apple Developer account for the HealthKit capability, and Apple's health-data disclosure at submission.

## Admin

A small server-rendered back office lives at `/admin` (users, plans, wellbeing mode, AI cost). It signs in with email and
password into a cookie session (8 hours) and only for users flagged `admin`; the API bearer token does not work there.

```bash
bin/rails 'admin:grant[you@example.com]'    # give access; admin:revoke removes it
```
