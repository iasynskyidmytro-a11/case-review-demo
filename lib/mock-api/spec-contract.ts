import { readFileSync } from "node:fs";
import { MIMEType } from "node:util";
import Ajv2020, { type ValidateFunction } from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { parse } from "yaml";

const METHODS = ["get", "put", "post", "delete"] as const;
type Method = (typeof METHODS)[number];

type ResponseObject = { $ref?: string; content?: Record<string, unknown> };
type Operation = {
  operationId: string;
  responses: Record<string, ResponseObject>;
};
type Spec = {
  servers: { url: string }[];
  paths: Record<string, Partial<Record<Method, Operation>>>;
  components: { responses: Partial<Record<string, ResponseObject>> };
};

// From the root of the project, where the tests are started.
const SPEC_FILE = "openapi/case-review.yaml";
const SPEC_KEY = "case-review";

const spec = parse(readFileSync(SPEC_FILE, "utf8")) as Spec;

const ajv = new Ajv2020({ strict: true, allErrors: true });
addFormats(ajv);
// Strict mode refuses unknown keywords, and Ajv compiles the root to follow
// a `$ref`: these are its members and the one OpenAPI keyword in use.
ajv.addVocabulary([
  "openapi",
  "info",
  "servers",
  "security",
  "tags",
  "paths",
  "components",
  "discriminator",
]);
ajv.addSchema(spec, SPEC_KEY);

function pointer(...parts: string[]): string {
  return parts
    .map((part) => `/${part.replaceAll("~", "~0").replaceAll("/", "~1")}`)
    .join("");
}

function validatorAt(at: string): ValidateFunction {
  const found = ajv.getSchema(`${SPEC_KEY}#${at}`);
  if (found === undefined) throw new Error(`The spec has no schema at ${at}.`);
  return found;
}

function operations(): { template: string; method: Method; is: Operation }[] {
  return Object.entries(spec.paths).flatMap(([template, item]) =>
    METHODS.flatMap((method) => {
      const is = item[method];
      return is === undefined ? [] : [{ template, method, is }];
    }),
  );
}

function operationOf(request: Request) {
  const path = new URL(request.url).pathname;
  const found = operations().find(({ template, method }) => {
    const form = `${spec.servers[0]?.url ?? ""}${template}`;
    return (
      method === request.method.toLowerCase() &&
      new RegExp(`^${form.replaceAll(/\{[^}]+\}/g, "[^/]+")}$`).test(path)
    );
  });
  if (found === undefined) {
    throw new Error(`The spec has no request ${request.method} ${path}.`);
  }
  return found;
}

// Every answer the spec names, as "operationId status".
export const ANSWERS_OF_THE_SPEC: readonly string[] = operations().flatMap(
  ({ is }) =>
    Object.keys(is.responses).map((status) => `${is.operationId} ${status}`),
);

export function schemaOf(name: string): ValidateFunction {
  return validatorAt(pointer("components", "schemas", name));
}

export function parameterSchema(name: string): ValidateFunction {
  return validatorAt(pointer("components", "parameters", name, "schema"));
}

export function requestBodySchema(operationId: string): ValidateFunction {
  const found = operations().find(({ is }) => is.operationId === operationId);
  if (found === undefined) throw new Error(`No operation ${operationId}.`);
  return validatorAt(
    pointer(
      "paths",
      found.template,
      found.method,
      "requestBody",
      "content",
      "application/json",
      "schema",
    ),
  );
}

// An empty text when the data is valid.
export function problemsOf(validate: ValidateFunction, data: unknown): string {
  return validate(data)
    ? ""
    : ajv.errorsText(validate.errors, { dataVar: "body" });
}

// `charset=utf-8` is the one parameter that changes nothing in the reading.
function isMediaType(sent: string | null, named: string): boolean {
  if (sent === null) return false;
  try {
    const type = new MIMEType(sent);
    return (
      type.essence === named &&
      [...type.params].every(
        ([name, value]) =>
          name === "charset" && value.toLowerCase() === "utf-8",
      )
    );
  } catch {
    return false;
  }
}

const FRAME = /^event: (delta|done|error)\ndata: (.+)\n\n/;

type EventData = {
  type?: unknown;
  text?: unknown;
  message?: { text?: unknown };
};

// As sent: `event` and `data` lines only, deltas first, then one last event.
function checkStream(text: string, validate: ValidateFunction): void {
  const types: unknown[] = [];
  let pieces = "";
  let rest = text;
  while (rest !== "") {
    const frame = FRAME.exec(rest);
    if (frame === null) {
      throw new Error(`Not an event of the contract: ${rest.slice(0, 60)}`);
    }
    const [whole, name = "", json = ""] = frame;
    const data = JSON.parse(json) as EventData;
    const problems = problemsOf(validate, data);
    if (problems !== "") {
      throw new Error(`Event ${String(types.length + 1)}: ${problems}`);
    }
    if (data.type !== name) {
      throw new Error(`An event named ${name} holds the data of another.`);
    }
    if (types.includes("done") || types.includes("error")) {
      throw new Error("An event follows the last one.");
    }
    if (data.type === "delta") pieces += String(data.text);
    if (data.type === "done" && data.message?.text !== pieces) {
      throw new Error("The text of done is not the deltas joined.");
    }
    types.push(data.type);
    rest = rest.slice(whole.length);
  }
  if (types.at(-1) !== "done" && types.at(-1) !== "error") {
    throw new Error("The stream ends without done or error.");
  }
}

export async function checkAnswer(
  request: Request,
  response: Response,
): Promise<string> {
  const { template, method, is } = operationOf(request);
  const status = String(response.status);
  const name = `${is.operationId} ${status}`;
  const named = is.responses[status] as ResponseObject | undefined;
  if (named === undefined) {
    throw new Error(`The spec does not name the answer ${name}.`);
  }

  const shared = named.$ref?.replace("#", "");
  const at = shared ?? pointer("paths", template, method, "responses", status);
  const content =
    shared === undefined
      ? named.content
      : spec.components.responses[shared.split("/").at(-1) ?? ""]?.content;
  const mediaTypes = Object.keys(content ?? {});
  const sent = response.headers.get("content-type");
  const text = await response.text();

  if (mediaTypes.length === 0) {
    if (sent !== null || text !== "") {
      throw new Error(`${name} must have no body and no content type.`);
    }
    return name;
  }
  if (mediaTypes.length > 1) {
    throw new Error(`${name} has more than one media type in the spec.`);
  }
  const mediaType = mediaTypes[0];
  if (!isMediaType(sent, mediaType)) {
    throw new Error(
      `${name} has the content type ${String(sent)}, not ${mediaType}.`,
    );
  }

  const validate = validatorAt(
    `${at}${pointer("content", mediaType, "schema")}`,
  );
  if (mediaType === "text/event-stream") checkStream(text, validate);
  else {
    const problems = problemsOf(validate, JSON.parse(text));
    if (problems !== "") throw new Error(`${name}: ${problems}`);
  }
  return name;
}
