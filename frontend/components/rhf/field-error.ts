import type { FieldErrors, FieldValues } from "react-hook-form";

export function getFieldErrorMessage(
  errors: FieldErrors<FieldValues>,
  name: string,
) {
  const error = name.split(".").reduce<unknown>((current, key) => {
    if (!current || typeof current !== "object") return undefined;
    return (current as Record<string, unknown>)[key];
  }, errors);

  if (!error || typeof error !== "object" || !("message" in error)) {
    return undefined;
  }

  const message = error.message;
  if (message == null || message === "") return undefined;
  return String(message);
}
