import { getCaseReviewDemoAPI } from "@/lib/api/generated/case-review";

export type * from "@/lib/api/generated/case-review.schemas";

export type Transport = (request: Request) => Promise<Response>;

export type ApiClientOptions = {
  // A path such as "/v1" works in a browser only.
  baseUrl: string;
  transport?: Transport;
};

export type ApiClient = ReturnType<typeof getCaseReviewDemoAPI>;

// The generated client escapes ids, so a character the spec does not allow
// in one cannot match here.
const PATH_OF_THE_SPEC = /^(?:\/[A-Za-z0-9-]+)+$/;

// Any status comes back as a result, also one the types do not list: a
// caller takes only the success status it expects as success.
export function createApiClient({
  baseUrl,
  transport = (request) => fetch(request),
}: ApiClientOptions): ApiClient {
  const base = baseUrl.replace(/\/+$/, "");

  return getCaseReviewDemoAPI((path, init) => {
    // The generated client asks for the paths of the spec, as strings.
    if (typeof path !== "string") {
      throw new TypeError(
        "The API client was given something other than a path.",
      );
    }
    if (!PATH_OF_THE_SPEC.test(path)) {
      throw new RangeError(
        "An id in the request has a character that the API does not allow.",
      );
    }
    return transport(new Request(`${base}${path}`, init));
  });
}
