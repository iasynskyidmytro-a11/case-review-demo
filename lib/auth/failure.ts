export type SignInFailure = "cancelled" | "too-many-attempts" | "failed";

// A sign-in that did not work ends on the sign-in page with the reason in
// the `error` parameter. Microsoft calls a sign-in that the visitor refused
// `access_denied`; every other reason is shown as one plain failure.
export function failureFromCallback(
  error: string | string[] | undefined,
): SignInFailure | null {
  if (error === undefined) return null;
  return error === "access_denied" ? "cancelled" : "failed";
}
