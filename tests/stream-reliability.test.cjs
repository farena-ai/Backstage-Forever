"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const providers = require("../src/core/providers.cjs");
const { CompanionService } = require("../src/core/companion-service.cjs");
const { CompanionContext } = require("../src/core/companion-context.cjs");
const { CompanionRequest } = require("../src/core/companion-request.cjs");
const { MemoryService } = require("../src/core/memory.cjs");
const { InGameAsk } = require("../src/core/ask-in-game.cjs");

const ask = (provider, fetcher, extra = {}) =>
  providers.ask(
    {
      provider,
      prompt: "Help me compare hunter pets",
      model: "fixture",
      apiKey: "fixture",
      onDelta() {},
      ...extra,
    },
    fetcher,
  );
const sse = (...events) =>
  events
    .map(
      (e) =>
        "data: " + (typeof e === "string" ? e : JSON.stringify(e)) + "\r\n\r\n",
    )
    .join("");
const chat = (content) => ({ choices: [{ delta: { content } }] });
function response(text, ndjson = false, after = () => {}) {
  return {
    ok: true,
    headers: {
      get: () => (ndjson ? "application/x-ndjson" : "text/event-stream"),
    },
    body: (async function* () {
      for (const byte of Buffer.from(text)) yield Buffer.from([byte]);
      after();
    })(),
  };
}
for (const [id, part, end] of [
  ["local", sse(chat("北🐺")), sse("[DONE]")],
  [
    "openai",
    sse({ type: "response.output_text.delta", delta: "北🐺" }),
    sse({ type: "response.completed", response: { status: "completed" } }),
  ],
  [
    "anthropic",
    sse({
      type: "content_block_delta",
      delta: { type: "text_delta", text: "北🐺" },
    }),
    sse({ type: "message_stop" }),
  ],
  ["ollama", '{"message":{"content":"北🐺"}}\n', '{"done":true}'],
]) {
  const fetchText = (text) => async () => response(text, id === "ollama");
  test(
    id + " preserves split UTF-8 and requires a successful terminal event",
    async () => {
      const seen = [];
      assert.equal(
        await ask(id, fetchText(part + end), { onDelta: (t) => seen.push(t) }),
        "北🐺",
      );
      assert.deepEqual(seen, ["北🐺"]);
    },
  );
  test(id + " rejects truncated and failed streams", async () => {
    const error =
      id === "ollama"
        ? '{"error":"PRIVATE"}\n'
        : sse({ type: "error", error: "PRIVATE" });
    for (const tail of [
      "",
      error + end,
      id === "ollama" ? "{\n" + end : sse("{") + end,
    ])
      await assert.rejects(
        ask(id, fetchText(part + tail)),
        /^(?!.*PRIVATE).*(Provider|Could not reach)/,
      );
  });
}
test("incomplete provider responses never become answers", async () => {
  for (const [id, text] of [
    [
      "local",
      sse(chat("half"), { choices: [{ finish_reason: "length" }] }, "[DONE]"),
    ],
    [
      "openai",
      sse(
        { type: "response.output_text.delta", delta: "half" },
        { type: "response.incomplete" },
        "[DONE]",
      ),
    ],
    [
      "anthropic",
      sse(
        {
          type: "content_block_delta",
          delta: { type: "text_delta", text: "half" },
        },
        { type: "message_delta", delta: { stop_reason: "max_tokens" } },
        { type: "message_stop" },
      ),
    ],
    [
      "ollama",
      '{"message":{"content":"half"},"done":true,"done_reason":"length"}',
    ],
  ])
    await assert.rejects(ask(id, async () => response(text, id === "ollama")));
});
function toolKit() {
  return {
    definitions: [
      {
        name: "lookup",
        description: "Find NPC",
        parameters: { type: "object" },
      },
    ],
    instruction: "Use lookup",
    trace: [],
    async call(name, args) {
      this.trace.push([
        name,
        typeof args === "string" ? JSON.parse(args) : args,
      ]);
      return "PRIVATE_RESULT";
    },
  };
}
test("default tool path streams answer text live, assembling arguments privately before lookup", async () => {
  const tools = toolKit(),
    seen = [],
    requests = [];
  const fragment = (fn) => ({
    choices: [
      { delta: { tool_calls: [{ index: 0, id: "lookup1", function: fn }] } },
    ],
  });
  const answer = await ask(
    "local",
    async (_, req) => {
      requests.push(JSON.parse(req.body));
      if (requests.length === 1)
        return response(
          sse(
            fragment({ name: "lookup", arguments: '{"q":' }),
            fragment({ arguments: '"PRIVATE"}' }),
            { choices: [{ finish_reason: "tool_calls" }] },
            "[DONE]",
          ),
        );
      return response(sse(chat("Go "), chat("north."), "[DONE]"), false, () =>
        assert.deepEqual(seen, ["Go ", "Go north."]),
      );
    },
    { tools, onDelta: (t) => seen.push(t) },
  );
  assert.deepEqual(tools.trace, [["lookup", { q: "PRIVATE" }]]);
  assert.ok(requests.every((b) => b.stream && b.tools.length));
  assert.equal(requests[1].messages.at(-1).content, "PRIVATE_RESULT");
  assert.equal(answer, "Go north.");
  assert.deepEqual(seen, ["Go ", "Go north."]);
});
test("a cancelled stream cannot send late text to a subsequent request", async () => {
  const state = {
    activeProfileId: "A",
    profiles: [{ id: "A", name: "A" }],
    provider: { id: "ollama", model: "fixture" },
    memories: [],
  };
  const store = { state, getKey: () => "" },
    context = new CompanionContext(() => state),
    requests = new CompanionRequest(context);
  const pending = [];
  const ai = {
    ...providers,
    ask: (input) => new Promise((resolve) => pending.push({ input, resolve })),
  };
  const service = new CompanionService({
    store,
    context,
    requests,
    ai,
    memory: new MemoryService({ store, context }),
    knowledge: { index: () => undefined },
  });
  const input = {
    provider: "ollama",
    prompt: "Help me compare hunter pet choices",
    shareProfile: false,
  };
  const seen = [];
  const first = service.askStream(input, (t) => seen.push(t));
  requests.cancel();
  await assert.rejects(first, /stopped/);
  const next = service.askStream(input, (t) => seen.push(t));
  pending[0].input.onDelta("stale");
  pending[0].resolve("stale");
  pending[1].input.onDelta("new");
  pending[1].resolve("new");
  await next;
  pending[1].input.onDelta("late");
  assert.deepEqual(seen, ["new"]);
});
test("panel accepts first token immediately and ignores late text after failure", async () => {
  let send;
  const states = [];
  const panel = new InGameAsk({
    now: () => 0,
    panel: { show: (x) => states.push(x.status) },
    getState: () => ({ provider: { id: "local" } }),
    companion: {
      async askStream(_, delta) {
        send = delta;
        delta("partial");
        throw Error("Provider reply interrupted.");
      },
    },
  });
  await panel.askTyped("Help me compare hunter pets");
  send("late");
  assert.deepEqual(states, ["thinking", "streaming", "error"]);
  assert.equal(panel.handled, 0);
});

for (const [provider, lookup, final] of [
  [
    "ollama",
    '{"message":{"tool_calls":[{"function":{"name":"lookup","arguments":{"q":"PRIVATE"}}}]}}\n{"done":true}',
    '{"message":{"content":"North"},"done":true}',
  ],
  [
    "openai",
    sse(
      { type: "response.function_call_arguments.delta", delta: "PRIVATE" },
      {
        type: "response.completed",
        response: {
          output: [
            {
              type: "function_call",
              name: "lookup",
              call_id: "id",
              arguments: '{"q":"PRIVATE"}',
            },
          ],
        },
      },
    ),
    sse(
      { type: "response.output_text.delta", delta: "North" },
      { type: "response.completed", response: { status: "completed" } },
    ),
  ],
  [
    "anthropic",
    sse(
      {
        type: "content_block_start",
        index: 0,
        content_block: {
          type: "tool_use",
          id: "id",
          name: "lookup",
          input: {},
        },
      },
      {
        type: "content_block_delta",
        index: 0,
        delta: { type: "input_json_delta", partial_json: '{"q":' },
      },
      {
        type: "content_block_delta",
        index: 0,
        delta: { type: "input_json_delta", partial_json: '"PRIVATE"}' },
      },
      { type: "content_block_stop", index: 0 },
      { type: "message_delta", delta: { stop_reason: "tool_use" } },
      { type: "message_stop" },
    ),
    sse(
      {
        type: "content_block_delta",
        delta: { type: "text_delta", text: "North" },
      },
      { type: "message_stop" },
    ),
  ],
]) {
  test(
    provider + " confirms the lookup before streaming the answer",
    async () => {
      const tools = toolKit(),
        seen = [],
        requests = [];
      const answer = await ask(
        provider,
        async (_, req) => {
          requests.push(JSON.parse(req.body));
          return response(
            requests.length === 1 ? lookup : final,
            provider === "ollama",
          );
        },
        { tools, onDelta: (t) => seen.push(t) },
      );
      assert.deepEqual(tools.trace, [["lookup", { q: "PRIVATE" }]]);
      assert.equal(requests.length, 2);
      assert.match(JSON.stringify(requests[1]), /PRIVATE_RESULT/);
      assert.deepEqual(seen, ["North"]);
      assert.equal(answer, "North");
    },
  );
}

test("a failed tool stream never performs the lookup or retries without tools", async () => {
  const tools = toolKit(),
    seen = [];
  let attempts = 0;
  await assert.rejects(
    ask(
      "local",
      async () => {
        attempts++;
        return response(
          sse({
            choices: [
              {
                delta: {
                  tool_calls: [
                    {
                      index: 0,
                      id: "id",
                      function: { name: "lookup", arguments: "{}" },
                    },
                  ],
                },
              },
            ],
          }),
        );
      },
      { tools, onDelta: (t) => seen.push(t) },
    ),
  );
  assert.equal(attempts, 1);
  assert.deepEqual(tools.trace, []);
  assert.deepEqual(seen, []);
});

test("a provider ignoring stream mode still returns a single complete text update", async () => {
  const seen = [];
  const json = (body) => async () => ({
    ok: true,
    headers: { get: () => "application/json" },
    body: [Buffer.from(JSON.stringify(body))],
  });
  assert.equal(
    await ask("ollama", json({ done: true, message: { content: "North" } }), {
      onDelta: (t) => seen.push(t),
    }),
    "North",
  );
  assert.deepEqual(seen, ["North"]);
  await assert.rejects(
    ask("ollama", json({ done: false, message: { content: "partial" } })),
  );
});
