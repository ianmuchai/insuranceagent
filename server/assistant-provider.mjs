const OPENROUTER_CHAT_URL = "https://openrouter.ai/api/v1/chat/completions";

function textFromContent(content) {
  if (typeof content === "string") return content.trim();
  if (!Array.isArray(content)) return "";
  return content.map((part) => typeof part?.text === "string" ? part.text : "").join("").trim();
}

export async function requestOpenRouterChat({ apiKey, model, instructions, history, message, fetchImpl = fetch }) {
  let response;
  try {
    response = await fetchImpl(OPENROUTER_CHAT_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "X-OpenRouter-Title": "BizYako Insurance Workspace",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: instructions },
          ...history,
          { role: "user", content: message },
        ],
        max_tokens: 700,
        temperature: 0.3,
      }),
      signal: AbortSignal.timeout(45000),
    });
  } catch {
    throw Object.assign(new Error("AI provider is temporarily unavailable."), { status: 502 });
  }

  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error("AI provider request failed."), { status: 502 });
  const reply = textFromContent(result.choices?.[0]?.message?.content);
  if (!reply) throw Object.assign(new Error("AI provider returned no text."), { status: 502 });
  return { reply, model: result.model || model };
}
