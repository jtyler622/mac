export type LibraryTerpene = {
  terpene_id: number;
  name: string;
  color: string | null;
  smells: string[];
  about: string;
  found_in: string[];
  known_for: string[];
  reports: number;
  in_my_profile: boolean;
  my_logs: number;
  my_avg_hearts: number | null;
  my_feelings: string[];
};

export const terpeneSlug = (name: string) => encodeURIComponent(name.toLowerCase());
export const terpeneHref = (name: string) => `/terpenes/${terpeneSlug(name)}`;

/** Shown wherever terpene effects are described. */
export const BODY_NOTE =
  "Everyone's body chemistry is different, so the same terpene can feel different for you than for a friend. Your journal shows what each one does for you. This is general info, not medical advice.";
