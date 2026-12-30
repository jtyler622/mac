/** Who the invite is from, everywhere it shows: the message, the link preview and the pages it opens (JT's wording, 2026-12-29). */
export const inviteLine = (name: string) => `${name} invited you to sesh with them`;

/** The whole message a member sends; the link goes after it. */
export const inviteMessage = (name: string) =>
  `${inviteLine(name)}. This is my invite and rewards code for Let's Sesh and it's your ticket in.`;
