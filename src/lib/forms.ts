export type FormState = {
  error?: string;
  values?: Record<string, string>;
};

export const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
