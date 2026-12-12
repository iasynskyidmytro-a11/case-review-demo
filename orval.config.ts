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
      formatter: "biome",
      // So an id cannot turn a request into one for another path.
      urlEncodeParameters: true,
      override: {
        enumGenerationType: "union",
        fetch: {
          // Lets `lib/api/client.ts` give the client its transport.
          httpClientInjection: "factory",
        },
      },
    },
  },
});
