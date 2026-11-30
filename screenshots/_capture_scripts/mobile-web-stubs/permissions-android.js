const S = () => (globalThis.__dubash ||= {});
const PermissionsAndroid = {
  PERMISSIONS: { RECORD_AUDIO: "mic", CAMERA: "camera", POST_NOTIFICATIONS: "notifications" },
  RESULTS: { GRANTED: "granted", DENIED: "denied" },
  check: async (p) => !!(S().perms || {})[p],
  request: async (p) => { (S().perms ||= {})[p] = true; return "granted"; },
};
export default PermissionsAndroid;
