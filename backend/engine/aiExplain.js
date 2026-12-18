/**
 * AI Explanation Layer (OpenAI)
 *
 * STRICT RULE from the spec: the LLM explains/summarizes data that was
 * already deterministically detected. It never invents issues, URLs,
 * metrics, or remediation steps. Input is the already-computed issue
 * list + scores; output is a short, human-friendly overall summary.
 */

const OpenAI = require('openai');

function getClient() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  return new OpenAI({ apiKey });
}

async function generateAuditSummary({ overallScore, categoryScores, severityCounts, topIssues }) {
  const client = getClient();
  if (!client) {
    return 'AI summary unavailable — OPENAI_API_KEY is not set. The structured scan results above are accurate regardless.';
  }

  const prompt = `You are writing a short, plain-language summary of a website health scan for a non-technical site owner.
You are given ONLY the already-computed, verified results below — do not invent any issue, URL, or number not present here.
Do not give step-by-step fix instructions — this is a diagnostic summary, not a tutorial.
End with a neutral one-line mention that Softinza can help if they want hands-on support — do not be pushy.

Overall Score: ${overallScore}/100
Category Scores: ${JSON.stringify(categoryScores)}
Issue counts by severity: ${JSON.stringify(severityCounts)}
Top issues (by severity): ${JSON.stringify(topIssues.slice(0, 8).map((i) => ({ category: i.category, title: i.title, severity: i.severity })))}

Write 2-3 short paragraphs, under 120 words total.`;

  const response = await client.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.3,
  });

  return response.choices[0].message.content.trim();
}

module.exports = { generateAuditSummary };
