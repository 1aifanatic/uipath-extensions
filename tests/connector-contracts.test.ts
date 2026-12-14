import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

const extensions = "nodes/uipath/connectors";
const reviewed = {
  "airtable/app/element/v4/scripts/listTables.js":
    "5f0160123b502a2c6f8e0f91002b91c802fd2a638d53be51ca19fcabba24c1ad",
  "langfuse/app/element/v4/scripts/getProject.js":
    "ec1b30f97476bc1e0d68726381a0dc2467daf6970b16f1f696db8a4fb94b657b",
};

const tables = "airtable/app/element/v4/scripts/listTables.js";
const project = "langfuse/app/element/v4/scripts/getProject.js";

function invoke(
  path: keyof typeof reviewed,
  query: Record<string, string>,
  body: unknown,
  status = 200,
) {
  const source = readFileSync(`${extensions}/${path}`, "utf8").replaceAll(
    "\r\n",
    "\n",
  );
  // Only the two reviewed scripts can run. Never evaluate changed publisher code on a node PR.
  if (createHash("sha256").update(source).digest("hex") !== reviewed[path]) {
    throw new Error(`Review ${path} before updating its contract digest`);
  }
  const http = vi.fn(async () => ({
    ok: status < 400,
    status,
    body,
    headers: { "retry-after": "30" },
  }));
  const response: Promise<unknown> = runInNewContext(
    `${source}\nexecute(context)`,
    {
      context: { request: { query } },
      intsvc: { http },
    },
    { timeout: 1000, contextCodeGeneration: { strings: false, wasm: false } },
  );
  return { http, response };
}

describe("connector contracts", () => {
  it("binds the selected Airtable base to the table lookup for each records operation", () => {
    const records = JSON.parse(
      readFileSync(
        `${extensions}/airtable/app/element/v4/objects/records/metadata.json`,
        "utf8",
      ),
    );
    const methods = Object.values<{ parameters: { name: string }[] }>(
      records.metadata.method,
    );
    expect(methods.length).toBeGreaterThan(0);
    for (const { parameters } of methods) {
      expect(parameters.find((p) => p.name === "tableId")).toMatchObject({
        reference: {
          scriptRef: "listTables",
          lookupValue: "value",
          lookupNames: ["name"],
          query: { baseId: "{baseId}" },
        },
      });
    }
  });

  it.each(["appEast", "appWest"])(
    "maps tables from %s to independent picker options",
    async (baseId) => {
      const id = `tbl${baseId}`;
      const { http, response } = invoke(
        tables,
        { baseId },
        { tables: [{ id, name: "Orders" }] },
      );
      await expect(response).resolves.toMatchObject({
        status: 200,
        body: [{ value: id, name: `Orders (${id})` }],
      });
      expect(http).toHaveBeenCalledExactlyOnceWith({
        method: "GET",
        url: `/meta/bases/${baseId}/tables`,
      });
    },
  );

  it("rejects an empty base before making a request", async () => {
    const { http, response } = invoke(tables, {}, {});
    await expect(response).resolves.toMatchObject({
      status: 400,
      body: { message: "Base is required." },
    });
    expect(http).not.toHaveBeenCalled();
  });

  it("returns a Langfuse project object for downstream field access", async () => {
    const item = { id: "p1", name: "QA" };
    const { http, response } = invoke(project, {}, { data: [item] });
    await expect(response).resolves.toMatchObject({ status: 200, body: item });
    expect(http).toHaveBeenCalledExactlyOnceWith({
      method: "GET",
      url: "/api/public/projects",
    });
  });

  it("reports an empty Langfuse project list", async () => {
    await expect(
      invoke(project, {}, { data: [] }).response,
    ).resolves.toMatchObject({ status: 404, ok: false });
  });

  for (const path of [tables, project] as const) {
    it.each([401, 403, 429])(
      `${path} preserves provider status %i`,
      async (status) => {
        const { response } = invoke(path, { baseId: "appEast" }, {}, status);
        await expect(response).resolves.toMatchObject({
          ok: false,
          status,
          body: { message: expect.any(String) },
          ...(status === 429 ? { headers: { "retry-after": "30" } } : {}),
        });
      },
    );
  }
});
