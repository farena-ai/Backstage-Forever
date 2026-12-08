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
  let size = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > 1000000) {
      await response.body.cancel().catch(() => {});
      throw new Error("Provider reply is too large.");
    }
    chunks.push(Buffer.from(chunk));
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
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
  if (!ct.includes("event-stream") && !ct.includes("ndjson")) {
    let size = 0;
    const chunks = [];
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > 1000000) { await response.body.cancel().catch(() => {}); throw new Error("Provider reply is too large."); }
      chunks.push(Buffer.from(chunk));
    }
    const text = extractText(provider, JSON.parse(Buffer.concat(chunks).toString("utf8")));
    if (text) onDelta(text);
    return text;
  }
  let size = 0, buf = "", full = "";
  const isOllama = ["ollama", "ollama-cloud"].includes(provider);
  const handleLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    if (isOllama) {
      try {
        const obj = JSON.parse(trimmed);
        const delta = obj.message?.content;
        if (typeof delta === "string" && delta) { full += delta; onDelta(full); }
      } catch {}
      return;
    }
    if (!trimmed.startsWith("data:")) return;
    const payload = trimmed.slice(5).trim();
    if (!payload || payload === "[DONE]") return;
    try {
      const obj = JSON.parse(payload);
      let delta = "";
      if (provider === "anthropic") {
        if (obj.type === "content_block_delta" && obj.delta?.type === "text_delta") delta = obj.delta.text || "";
      } else if (provider === "openai") {
        if (obj.type === "response.output_text.delta") delta = obj.delta || "";
      } else {
        delta = obj.choices?.[0]?.delta?.content || "";
      }
      if (delta) { full += delta; onDelta(full); }
    } catch {}
  };
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > 1000000) { await response.body.cancel().catch(() => {}); throw new Error("Provider reply is too large."); }
    buf += Buffer.from(chunk).toString("utf8");
    let nl;
    while ((nl = buf.indexOf("\n")) >= 0) {
      handleLine(buf.slice(0, nl));
      buf = buf.slice(nl + 1);
    }
  }
  if (buf.trim()) handleLine(buf);
  return full;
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
  const post = (b) => postJson(fetcher, base + route, headers, b, signal);
  const runStream = () => postStream(fetcher, base + route, headers, { ...body, stream: true }, signal, provider, onDelta);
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
        out = typeof onDelta === "function" ? await runStream() : extractText(provider, await post(body));
      }
    } else {
      out = typeof onDelta === "function" ? await runStream() : extractText(provider, await post(body));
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
