/**
 * Sign release builds with the Dubash release key when its env vars are set
 * (see credentials/keystore.properties, which is gitignored). Without them the
 * template's debug signing is kept, so `prebuild` never needs secrets.
 *
 *   set -a; source credentials/keystore.properties; set +a
 *   cd android && ./gradlew assembleRelease
 */
const { withAppBuildGradle } = require("expo/config-plugins");

const MARKER = "// dubash: release signing";

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (src.includes(MARKER)) return cfg;

    src = src.replace(
      /signingConfigs \{\n/,
      `signingConfigs {
        ${MARKER}
        release {
            if (System.getenv("DUBASH_KEYSTORE")) {
                storeFile file(System.getenv("DUBASH_KEYSTORE"))
                storePassword System.getenv("DUBASH_KEYSTORE_PASSWORD")
                keyAlias System.getenv("DUBASH_KEY_ALIAS")
                keyPassword System.getenv("DUBASH_KEY_PASSWORD")
            }
        }
`,
    );
    // In the release buildType, use the release key when it is configured.
    src = src.replace(
      /(release \{\n(?:\s*\/\/.*\n)*\s*)signingConfig signingConfigs\.debug/,
      `$1signingConfig System.getenv("DUBASH_KEYSTORE") ? signingConfigs.release : signingConfigs.debug`,
    );
    cfg.modResults.contents = src;
    return cfg;
  });
};
