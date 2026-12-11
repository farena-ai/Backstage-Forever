"use strict";
const v = require("./validation.cjs");
const { INSTRUCTION: instruction, LOCAL_INSTRUCTION: localInstruction } = require("./wow-policy.cjs");
function approvedProfile(p, { knowledge, prompt = "", reportedLocation } = {}) {
  const out = {};
  for (const key of [
    "name",
    "className",
    "level",
    "realm",
    "race",
    "sex",
    "faction",
  ]) {
    if (typeof p[key] === "string") out[key] = p[key].slice(0, 200);
    else if (
      key === "level" &&
      Number.isInteger(p[key]) &&
      p[key] >= 1 &&
      p[key] <= 1000
    )
      out[key] = p[key];
  }
  if (p.location) {
    const location = {};
    for (const key of ["zone", "subZone"])
      if (typeof p.location[key] === "string")
        location[key] = p.location[key].slice(0, 200);
    for (const key of ["mapId", "x", "y"])
      if (
        Number.isFinite(p.location[key]) &&
        p.location[key] >= 0 &&
        (key === "mapId"
          ? Number.isSafeInteger(p.location[key])
          : p.location[key] <= 1)
      )
        location[key] = p.location[key];
    out.location = location;
  }
  require('./companion-location.cjs').applyLocationContext(out,p,reportedLocation);
  const stamp = p.source?.updatedAt ?? p.snapshotUpdatedAt;
  if (typeof stamp === "string" && Number.isFinite(Date.parse(stamp)))
    out.snapshotUpdatedAt = stamp;
  const {
    validateQuestData,
    validateProgress,
    validateHistory,
  } = require("./quest-data.cjs");
  if (p.quests !== undefined)
    out.quests = validateQuestData(p.quests)
      .slice(0, 10)
      // Quest log text stays out of the shared context; lookup tools return it per quest.
      .map(({ text, ...q }) => ({ ...q, objectives: q.objectives.slice(0, 3) }));
  if (p.progress !== undefined) out.progress = validateProgress(p.progress);
  if (p.history !== undefined) {
    const h = validateHistory(p.history);
    out.history = {
      ...(h.completedCount !== undefined
        ? { completedCount: h.completedCount }
        : {}),
      recent: h.recent.slice(0, 10),
    };
  }
  const { referenceFacts, publicFacts } = require("./knowledge-context.cjs");
  const facts = knowledge
    ? referenceFacts(p, knowledge, prompt)
    : publicFacts(p.knowledge);
  if (facts) out.knowledge = facts;
  // Keep the preview and every transport within the same bounded context budget.
  while (JSON.stringify(out).length > 18000) {
    if (out.quests?.length > 3) out.quests.pop();
    else if (out.history?.recent?.length) out.history.recent.pop();
    else if (out.knowledge?.length > 1) out.knowledge.pop();
    else if (out.quests?.length) out.quests.pop();
    else break;
  }
  return out;
}
function profileContext(state, id, share, options) {
  if (!share) return "";
  const p = state.profiles.find((p) => p.id === id);
  if (!p) throw new Error("Choose a character before sharing context.");
  return (
    "Optional character context: " + JSON.stringify(approvedProfile(p, options))
  );
}
const PROVIDER_ERROR = /^(Provider (authentication|rate|request|reply|returned))/;
function statusError(status) {
  const e = new Error(
    [401, 403].includes(status)
      ? "Provider authentication failed. Check your API access and key."
      : status === 429
        ? "Provider rate or billing limit reached."
        : "Provider request failed. Check the connection and model.",
  );
  e.status = status;
  return e;
}
async function postJson(fetcher, url, headers, body, signal) {
  const response = await fetcher(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    redirect: "error",
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(60000)]) : AbortSignal.timeout(60000),
  });
  if (!response.ok) throw statusError(response.status);
  return readJson(response);
}
async function readJson(response) {
  let size = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > 1000000) {
      throw new Error("Provider reply is too large.");
    }
    chunks.push(Buffer.from(chunk));
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
}
function extractText(provider, data) {
  return ["ollama", "ollama-cloud"].includes(provider)
    ? data.message?.content
    : provider === "openai"
      ? data.output
          ?.filter((x) => x.type === "message")
          .flatMap((x) => x.content || [])
          .filter((x) => x.type === "output_text")
          .map((x) => x.text)
          .join("\n")
      : provider === "anthropic"
        ? data.content
            ?.filter((x) => x.type === "text")
            .map((x) => x.text)
            .join("\n")
        : data.choices?.[0]?.message?.content;
}

function incomplete() {
  throw new Error("Provider reply did not complete. Please try again.");
}
function checkCompletion(data) {
  const reason = data.choices?.[0]?.finish_reason ?? data.done_reason ?? data.stop_reason;
  if (
    data.error ||
    ["error", "response.failed", "response.incomplete"].includes(data.type) ||
    ["failed", "incomplete", "cancelled"].includes(data.status) ||
    (reason && !["stop", "tool_calls", "tool_use", "end_turn", "stop_sequence"].includes(reason))
  )
    incomplete();
}

// Convert a complete stream back to the same shape used by the bounded tool loop.
// Only assistant text reaches the panel. Tool arguments stay private until validated.
function streamRound(provider, onDelta) {
  const ollama = ["ollama", "ollama-cloud"].includes(provider);
  const chat = !ollama && provider !== "anthropic" && provider !== "openai";
  const calls = new Map(),
    blocks = new Map();
  let text = "",
    done = false,
    stopReason,
    output,
    hasTool = false;
  function append(delta) {
    if (delta == null || delta === "") return;
    if (typeof delta !== "string" || text.length + delta.length > 100000) incomplete();
    text += delta;
    if (!hasTool) onDelta(text);
  }
  function event(payload) {
    if ((chat || done) && payload === "[DONE]") {
      done = true;
      return;
    }
    const data = JSON.parse(payload);
    checkCompletion(data);
    if (done) incomplete();
    if (ollama) {
      for (const call of data.message?.tool_calls || []) calls.set(calls.size, call);
      hasTool = calls.size > 0;
      append(data.message?.content);
      done = data.done === true;
    } else if (provider === "openai") {
      if (data.item?.type === "function_call") hasTool = true;
      if (data.type === "response.output_text.delta") append(data.delta);
      if (data.type === "response.completed") {
        if (data.response?.error || (data.response?.status && data.response.status !== "completed"))
          incomplete();
        output = data.response?.output;
        done = true;
      }
    } else if (provider === "anthropic") {
      const block = blocks.get(data.index);
      if (data.type === "content_block_start") {
        const item = data.content_block;
        blocks.set(data.index, item);
        if (item.type === "tool_use") hasTool = true;
        if (item.type === "text") append(item.text);
      } else if (data.type === "content_block_delta") {
        const delta = data.delta;
        if (delta.type === "text_delta") {
          append(delta.text);
          if (block) block.text += delta.text;
        } else if (delta.type === "input_json_delta") {
          if (block?.type !== "tool_use" || typeof delta.partial_json !== "string") incomplete();
          block.json = (block.json || "") + delta.partial_json;
        }
      } else if (data.type === "message_delta") {
        checkCompletion(data.delta);
        stopReason = data.delta.stop_reason;
      } else if (data.type === "message_stop") done = true;
    } else {
      const choice = data.choices?.[0];
      const delta = choice?.delta;
      for (const part of delta?.tool_calls || []) {
        const index = part.index ?? 0;
        const call = calls.get(index) || { type: "function", function: { name: "", arguments: "" } };
        if (part.id) call.id = part.id;
        call.function.name += part.function?.name ?? "";
        call.function.arguments += part.function?.arguments ?? "";
        calls.set(index, call);
      }
      hasTool = calls.size > 0;
      append(delta?.content);
      if (choice?.finish_reason) stopReason = choice.finish_reason;
    }
  }
  function finish() {
    if (!done) incomplete();
    if (provider === "openai") {
      if (hasTool && !output?.some((item) => item.type === "function_call")) incomplete();
      return {
        output: output?.length
          ? output
          : [{ type: "message", content: [{ type: "output_text", text }] }],
      };
    }
    if (provider === "anthropic") {
      if (hasTool !== (stopReason === "tool_use")) incomplete();
      const content = [...blocks.values()];
      for (const item of content) {
        if (item.type === "tool_use" && item.json !== undefined) {
          item.input = JSON.parse(item.json);
          delete item.json;
        }
      }
      return { stop_reason: stopReason, content: hasTool ? content : [{ type: "text", text }] };
    }
    if (chat && stopReason && hasTool !== (stopReason === "tool_calls")) incomplete();
    const message = { content: text, tool_calls: [...calls.values()] };
    return ollama ? { message } : { choices: [{ message }] };
  }
  return { event, finish };
}

async function postStream(fetcher, url, headers, body, signal, provider, onDelta) {
  const response = await fetcher(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    redirect: "error",
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(60000)]) : AbortSignal.timeout(60000),
  });
  if (!response.ok) throw statusError(response.status);
  const ct = String(response.headers?.get?.("content-type") || "").toLowerCase();
  const ndjson = ct.includes("ndjson");
  if (!ct.includes("event-stream") && !ndjson) {
    const data = await readJson(response);
    checkCompletion(data);
    signal?.throwIfAborted();
    if (data.done === false) incomplete();
    const calls =
      data.message?.tool_calls?.length ||
      data.choices?.[0]?.message?.tool_calls?.length ||
      data.content?.some((item) => item.type === "tool_use") ||
      data.output?.some((item) => item.type === "function_call");
    const text = extractText(provider, data);
    if (!calls && typeof text === "string" && text) onDelta(text);
    return data;
  }
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const round = streamRound(provider, onDelta);
  let size = 0,
    buffer = "",
    fields = [];
  function line(raw) {
    const value = raw.trim();
    if (ndjson) {
      if (value) round.event(value);
    } else if (!value && fields.length) {
      round.event(fields.join("\n"));
      fields = [];
    } else if (value.startsWith("data:")) {
      fields.push(value.slice(5).trimStart());
    } else if (/^event:\s*error$/.test(value)) incomplete();
  }
  for await (const chunk of response.body) {
    signal?.throwIfAborted();
    size += chunk.byteLength;
    if (size > 1000000) throw new Error("Provider reply is too large.");
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const value of lines) line(value);
  }
  signal?.throwIfAborted();
  line(buffer + decoder.decode());
  line("");
  return round.finish();
}
async function ask(
  { provider, model, endpoint, apiKey, prompt, context = "", signal, tools, onDelta },
  fetcher = fetch,
) {
  v.provider(provider);
  v.str(model, 200, false);
  v.str(prompt, 12000, false);
  const base = v.endpoint(provider, endpoint);
  if (!v.NO_KEY.has(provider) && !apiKey)
    throw new Error("Save an API key for this provider first.");
  const sys = provider === "local" ? localInstruction : instruction;
  const input = [context, prompt].filter(Boolean).join("\n\n");
  const headers = { "Content-Type": "application/json" };
  let route, body;
  if (provider === "openai") {
    route = "/v1/responses";
    headers.Authorization = "Bearer " + apiKey;
    body = {
      model,
      instructions: sys,
      input,
      store: false,
      max_output_tokens: 2048,
    };
  } else if (provider === "anthropic") {
    route = "/v1/messages";
    headers["x-api-key"] = apiKey;
    headers["anthropic-version"] = "2023-06-01";
    body = {
      model,
      system: sys,
      max_tokens: 2048,
      messages: [{ role: "user", content: input }],
    };
  } else {
    route = ["ollama", "ollama-cloud"].includes(provider)
      ? "/api/chat"
      : (v.OPENAI_PREFIX[provider] || "/v1") + "/chat/completions";
    if (["xai", "ollama-cloud", "gemini", "groq"].includes(provider))
      headers.Authorization = "Bearer " + apiKey;
    body = {
      model,
      messages: [
        { role: "system", content: sys },
        { role: "user", content: input },
      ],
      stream: false,
      ...(["xai", "gemini", "groq", "local"].includes(provider) ? { max_tokens: 2048 } : {}),
    };
  }
  const post = typeof onDelta === "function"
    ? b => postStream(fetcher, base + route, headers, { ...b, stream: true }, signal, provider, onDelta)
    : b => postJson(fetcher, base + route, headers, b, signal);
  try {
    let out;
    if (tools?.definitions?.length) {
      const loop = require("./tool-loop.cjs");
      const system = sys + "\n\n" + tools.instruction;
      try {
        out =
          provider === "anthropic"
            ? await loop.anthropicLoop({ post, model, system, input, tools })
            : provider === "openai"
              ? await loop.responsesLoop({ post, model, instructions: system, input, tools, extra: { max_output_tokens: 2048 } })
              : await loop.chatLoop({ post, model, system, input, tools, ollama: ["ollama", "ollama-cloud"].includes(provider), extra: ["xai", "gemini", "groq", "local"].includes(provider) ? { max_tokens: 2048 } : {} });
      } catch (e) {
        // Some local/cloud models reject tool definitions (HTTP 400). Retry once, same
        // provider and model, as a plain question with the original bounded context.
        if (e.status !== 400 || tools.trace.length) throw e;
        tools.unsupported = true;
        out = extractText(provider, await post(body));
      }
    } else {
      out = extractText(provider, await post(body));
    }
    if (typeof out !== "string" || !out.trim())
      throw new Error("Provider returned no text. Check the chosen model.");
    return out;
  } catch (e) {
    if (PROVIDER_ERROR.test(e.message)) throw e;
    throw new Error(
      "Could not reach the provider or read its reply. Check your connection and model.",
    );
  }
}
module.exports = { ask, profileContext, approvedProfile };
