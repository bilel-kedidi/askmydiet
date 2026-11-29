const { withAndroidManifest, withMainActivity } = require("expo/config-plugins");

/** Activities pulled in by Google's ML Kit (via expo-camera) that ship with a hard-coded portrait lock. */
const LIBRARY_ACTIVITIES = [
  "com.google.mlkit.vision.codescanner.internal.GmsBarcodeScanningDelegateActivity",
  "com.google.mlkit.vision.documentscanner.internal.GmsDocumentScanningDelegateActivity",
];

const MARKER = "lockPortraitOnPhones";

const withoutManifestLocks = (config) =>
  withAndroidManifest(config, (c) => {
    const manifest = c.modResults.manifest;
    manifest.$["xmlns:tools"] = "http://schemas.android.com/tools";
    const activities = (manifest.application[0].activity ??= []);

    const main = activities.find((a) => a.$["android:name"] === ".MainActivity");
    if (main) delete main.$["android:screenOrientation"];

    for (const name of LIBRARY_ACTIVITIES) {
      let activity = activities.find((a) => a.$["android:name"] === name);
      if (!activity) activities.push((activity = { $: { "android:name": name } }));
      activity.$["tools:remove"] = "android:screenOrientation";
    }
    return c;
  });

const withPhonePortraitLock = (config) =>
  withMainActivity(config, (c) => {
    let src = c.modResults.contents;
    if (src.includes(MARKER)) return c;
    if (c.modResults.language !== "kt" || !/super\.onCreate\(\w+\)/.test(src) || src.includes("onConfigurationChanged")) {
      throw new Error("large-screens: MainActivity no longer matches what this plugin expects");
    }

    src = src.replace(/^(package .+\n)/m, "$1\nimport android.content.pm.ActivityInfo\nimport android.content.res.Configuration\n");
    src = src.replace(/(\n\s*super\.onCreate\(\w+\))/, `$1\n    ${MARKER}(resources.configuration)`);
    // Appended before the class's closing brace.
    src = src.replace(/\n}\s*$/, `

  // Folding or unfolding changes the screen size without recreating the activity.
  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    ${MARKER}(newConfig)
  }

  /** Phones stay in portrait; tablets and unfolded foldables rotate and resize freely. */
  private fun ${MARKER}(configuration: Configuration) {
    requestedOrientation =
      if (configuration.smallestScreenWidthDp < 600) ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
      else ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
  }
}
`);
    c.modResults.contents = src;
    return c;
  });

module.exports = (config) => withPhonePortraitLock(withoutManifestLocks(config));
