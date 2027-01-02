/** The ways to apply, in the words the student sees. The database keeps the short names. */
export const channels = {
  website: "Company website",
  board: "Job site, like LinkedIn",
  message: "Email or WhatsApp",
  person: "Someone I know",
  recruiter: "A recruiter",
  university: "My university"
} as const;
export type Channel = keyof typeof channels;
export const channelKeys = Object.keys(channels) as [Channel, ...Channel[]];
/** Somebody spoke for the student, instead of a message arriving from a stranger. */
export const throughSomeone = (channel: Channel) => channel === "person" || channel === "recruiter" || channel === "university";
