export const GoogleSignin = { configure() {}, hasPlayServices: async () => true, signIn: async () => ({ type: "cancelled" }), signOut: async () => {} };
export const isErrorWithCode = () => false;
export const isSuccessResponse = (r) => r && r.type === "success";
export const statusCodes = { IN_PROGRESS: "IN_PROGRESS", SIGN_IN_CANCELLED: "SIGN_IN_CANCELLED" };
