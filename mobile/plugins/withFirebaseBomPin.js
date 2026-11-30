/**
 * Pin the Firebase Android BOM used by @react-native-firebase.
 *
 * RNFB 27.2 defaults to BOM 35.2.0, whose firebase-auth 25.0.0 ships Kotlin
 * 2.4 metadata; React Native 0.88 compiles with Kotlin 2.2, which can only read
 * up to 2.3 ("Module was compiled with an incompatible version of Kotlin").
 * BOM 34.12.0 -> firebase-auth 24.0.1 (Kotlin 2.1 metadata) builds cleanly.
 * Remove this once the project's Kotlin is >= 2.3.
 *
 * Uses RNFB's documented root-project override: ext['react-native'].versions.
 */
const { withProjectBuildGradle } = require("expo/config-plugins");

const MARKER = "// dubash: firebase BOM pin";

module.exports = function withFirebaseBomPin(config, { bom = "34.12.0" } = {}) {
  return withProjectBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARKER)) {
      cfg.modResults.contents += `
${MARKER}
project.ext {
  set('react-native', [
    versions: [
      firebase: [bom: "${bom}"],
    ],
  ])
}
`;
    }
    return cfg;
  });
};
