/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: "widget",
  name: "AskMyDietWidget",
  displayName: "AskMyDiet",
  deploymentTarget: "17.0",
  colors: {
    $accent: "#16A34A",
    $widgetBackground: { color: "#0B1F17", darkColor: "#0B1F17" },
  },
  entitlements: {
    "com.apple.security.application-groups": config.ios.entitlements["com.apple.security.application-groups"],
  },
});
