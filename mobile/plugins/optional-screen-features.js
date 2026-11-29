const { withAndroidManifest } = require("expo/config-plugins");

/**
 * `orientation: "portrait"` makes the build declare android.hardware.screen.portrait as a *required* feature, which Play
 * Console uses to hide the app from tablets, desktops and Android XR. Mark it optional so those devices can install it
 *
 * (large-screens.js handles which screens are actually locked to portrait).
 */
module.exports = (config) =>
  withAndroidManifest(config, (c) => {
    const manifest = c.modResults.manifest;
    const features = (manifest["uses-feature"] ??= []);
    for (const name of ["android.hardware.screen.portrait", "android.hardware.screen.landscape"]) {
      const existing = features.find((f) => f.$["android:name"] === name);
      if (existing) existing.$["android:required"] = "false";
      else features.push({ $: { "android:name": name, "android:required": "false" } });
    }
    return c;
  });
