import { defineConfig } from "orval";

export default defineConfig({
  caseReview: {
    input: { target: "./openapi/case-review.yaml" },
    output: {
      target: "./lib/api/generated/case-review.ts",
      mode: "split",
      client: "fetch",
      // Anything else in this folder is deleted.
      clean: true,
      // So the generated files pass the format check with no exclusion.
      formatter: "biome",
      // So an id cannot turn a request into one for another path.
      urlEncodeParameters: true,
      override: {
        // Keeps the generated types file free of code that runs.
        enumGenerationType: "union",
        fetch: {
          // Lets `lib/api/client.ts` give the client its transport.
          httpClientInjection: "factory",
        },
      },
    },
  },
});
