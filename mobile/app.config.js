// app.json holds the static config; the release version can be overridden with APP_VERSION (e.g. in mobile/.env or an EAS env var).
module.exports = ({ config }) => ({
  ...config,
  version: process.env.APP_VERSION || config.version,
});
