const S = () => (globalThis.__dubash ||= {});
export async function getPermissionsAsync() { return { status: S().contactsGranted ? "granted" : "undetermined", granted: !!S().contactsGranted }; }
export async function requestPermissionsAsync() { S().contactsGranted = true; return { status: "granted", granted: true }; }
export const ContactField = { FULL_NAME: "name", PHONES: "phoneNumbers" };
export const Contact = { getAllDetails: async () => S().contacts || [] };
