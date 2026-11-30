const S = () => (globalThis.__dubash ||= {});
const auth = { get currentUser() { return S().user || null; } };
export const getAuth = () => auth;
export function onAuthStateChanged(_a, cb) { setTimeout(() => cb(S().user || null), 0); return () => {}; }
export const getIdToken = async () => "mock-token";
export const signOut = async () => {};
export async function signInWithPhoneNumber() { return { confirm: async () => {} }; }
export const GoogleAuthProvider = { credential: () => ({}) };
export const signInWithCredential = async () => {};
export default () => auth;
