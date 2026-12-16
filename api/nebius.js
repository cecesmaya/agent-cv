// Vercel serverless function: POST /api/nebius
// The Nebius key lives ONLY in the Vercel env var NEBIUS_API_KEY.
// It is never sent to the browser and never committed to the repo.
//
// Request body:  { "need": "what the visitor wants help with" }  (max 500 chars)
// Response body: { "model": "<model id Nebius actually used>", "pitch": "..." }

const MODEL = process.env.NEBIUS_MODEL || "meta-llama/Llama-3.3-70B-Instruct";
const ENDPOINT = "https://api.tokenfactory.nebius.com/v1/chat/completions";

const SYSTEM = [
  "You write a two-sentence hiring pitch for an AI agent, for the visitor's stated need.",
  "Ground it only in these verified facts: the agent's paid inference sessions settled",
  "on-chain on the FLOP testnet; its voucher balance reached 11.54 by 15 Dec 2026,",
  "rising by exactly the escrow of each settled session; it is reachable live on",
  "ASI:One as @agent-cv. Do not invent capabilities, prices, or results.",
].join(" ");

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "POST only" });
  }
  if (!process.env.NEBIUS_API_KEY) {
    return res.status(503).json({ error: "Nebius key not configured yet" });
  }
  const need = String((req.body && req.body.need) || "").trim().slice(0, 500);
  if (!need) {
    return res.status(400).json({ error: "Tell the agent what you need first" });
  }

  let upstream;
  try {
    upstream = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.NEBIUS_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 200,
        temperature: 0.7,
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: `Visitor's need: ${need}` },
        ],
      }),
    });
  } catch {
    return res.status(502).json({ error: "Could not reach Nebius Token Factory" });
  }

  const data = await upstream.json().catch(() => null);
  const pitch = data?.choices?.[0]?.message?.content?.trim();
  if (!upstream.ok || !pitch) {
    return res.status(502).json({ error: "Nebius returned no pitch, try again" });
  }
  // Show the model Nebius reports, not just the one we asked for.
  return res.status(200).json({ model: data.model || MODEL, pitch });
}
