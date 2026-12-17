import { MIN_AGE, ageOn } from "./age";

export const USERNAME_PATTERN = /^[A-Za-z0-9_.]{3,24}$/;
export const MIN_PASSWORD_LENGTH = 8;

export type SignUpInput = {
  displayName: string;
  username: string;
  email: string;
  password: string;
  year: number;
  month: number;
  day: number;
};

/** Returns the first problem with a sign-up form, or null if it looks right. */
export function checkSignUp(input: SignUpInput): string | null {
  if (!input.displayName.trim() || input.displayName.trim().length > 60) {
    return "Enter your name (up to 60 characters).";
  }
  if (!USERNAME_PATTERN.test(input.username)) {
    return "Usernames are 3 to 24 letters, numbers, dots or underscores.";
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) {
    return "Enter a valid email address.";
  }
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    return `Passwords need at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  const age = ageOn(input.year, input.month, input.day);
  if (age === null) return "That birthday doesn't look right.";
  if (age < MIN_AGE) return "Let's Sesh is only for adults 21 and older.";
  return null;
}

export function isoDate(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
