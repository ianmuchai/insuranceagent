import test from "node:test";
import assert from "node:assert/strict";
import { requestOpenRouterChat } from "../server/assistant-provider.mjs";

test("OpenRouter receives server-authenticated chat messages and returns the assistant reply", async () => {
  let request;
  const result = await requestOpenRouterChat({
    apiKey: "test-openrouter-key",
    model: "openai/gpt-4o-mini",
    instructions: "Keep the response concise.",
    history: [{ role: "assistant", content: "Hello." }],
    message: "How do I submit a claim?",
    fetchImpl: async (url, options) => {
      request = { url, options, body: JSON.parse(options.body) };
      return Response.json({ model: "openai/gpt-4o-mini", choices: [{ message: { content: "Use the claim form." } }] });
    },
  });

  assert.equal(request.url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(request.options.headers.Authorization, "Bearer test-openrouter-key");
  assert.equal(request.options.headers["X-OpenRouter-Title"], "BizYako Insurance Workspace");
  assert.deepEqual(request.body.messages.map(({ role }) => role), ["system", "assistant", "user"]);
  assert.equal(request.body.messages.at(-1).content, "How do I submit a claim?");
  assert.deepEqual(result, { reply: "Use the claim form.", model: "openai/gpt-4o-mini" });
});

test("OpenRouter content blocks are joined and provider failures are safely summarized", async () => {
  const result = await requestOpenRouterChat({
    apiKey: "test-openrouter-key",
    model: "test/model",
    instructions: "Help safely.",
    history: [],
    message: "Hello",
    fetchImpl: async () => Response.json({ choices: [{ message: { content: [{ type: "text", text: "Hello " }, { type: "text", text: "there." }] } }] }),
  });
  assert.equal(result.reply, "Hello there.");

  await assert.rejects(requestOpenRouterChat({
    apiKey: "test-openrouter-key",
    model: "test/model",
    instructions: "Help safely.",
    history: [],
    message: "Hello",
    fetchImpl: async () => new Response("unauthorized", { status: 401 }),
  }), { message: "AI provider request failed.", status: 502 });
});
