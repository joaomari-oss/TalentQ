import "server-only";
import { formatStrategicTopics, type StrategicTopics } from "@/lib/hunting";

type OpenAIResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  error?: {
    code?: string;
    message?: string;
    type?: string;
  };
};

type OllamaResponse = {
  message?: {
    content?: string;
  };
};

type ScoreResult = {
  score: number;
  justification: string;
};

type BooleanQueryResult = {
  booleanQuery: string;
  scrapingPlan: string[];
  requirementsRaw: string;
  provider: "groq" | "ollama" | "openai" | "fallback";
  message: string;
};

type CandidateScoreResult = {
  score: number;
  justification: string;
  provider: "groq" | "ollama" | "openai" | "fallback";
  message: string;
};

function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function extractJsonObject(raw: string): string {
  const firstBrace = raw.indexOf("{");
  const lastBrace = raw.lastIndexOf("}");

  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error("JSON invalido da IA.");
  }

  return raw.slice(firstBrace, lastBrace + 1);
}

function normalizeTokens(value: string): string[] {
  const lowered = value.toLowerCase();
  const stripped = lowered.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const tokens = stripped.match(/\b[a-z0-9+#.]{2,25}\b/g) ?? [];

  const stopWords = new Set([
    "and",
    "the",
    "for",
    "with",
    "from",
    "para",
    "com",
    "uma",
    "de",
    "da",
    "do",
    "das",
    "dos",
    "em",
    "que",
    "vaga",
    "head",
    "seu",
    "sua",
    "como",
    "mais",
  ]);

  return tokens.filter((token) => !stopWords.has(token));
}

function buildBooleanFallbackQuery(jobTitle: string, requirementsRaw: string): string {
  const source = `${jobTitle} ${requirementsRaw}`;
  const quotedTerms = Array.from(source.matchAll(/["']([^"']{2,40})["']/g)).map((match) =>
    cleanText(match[1]),
  );

  const tokenTerms = normalizeTokens(source).map((token) => token.toUpperCase() === token ? token : token);
  const uniqueTerms = Array.from(new Set([...quotedTerms, ...tokenTerms]))
    .filter((term) => term.length >= 2 && term.length <= 40)
    .slice(0, 8);

  const finalTerms = uniqueTerms.length > 0 ? uniqueTerms : [cleanText(jobTitle)];
  return finalTerms.map((term) => `"${term}"`).join(" AND ");
}

function buildFallbackScrapingPlan(jobTitle: string, topics: StrategicTopics): string[] {
  return [
    `Buscar no LinkedIn por ${jobTitle} com filtro de senioridade alinhado a: ${topics.seniorityContext || "senior"}.`,
    `Priorizar perfis com stack: ${topics.hardSkillsStack || "stack principal da vaga"}.`,
    `Classificar candidatos por evidencias de entrega em 90 dias: ${topics.keyDeliverablesKpis || "KPIs da vaga"}.`,
    `Aplicar filtro comportamental por cultura e soft skills: ${topics.cultureSoftSkills || "colaboracao e ownership"}.`,
    `Separar shortlist premium por diferenciais: ${topics.niceToHave || "diferenciais relevantes"}.`,
  ];
}

type HuntingJsonResult = {
  boolean_query: string;
  scraping_plan: string[];
};

function parseHuntingJson(raw: string): HuntingJsonResult {
  const parsed = JSON.parse(extractJsonObject(raw)) as Partial<HuntingJsonResult>;

  if (typeof parsed.boolean_query !== "string" || !parsed.boolean_query.trim()) {
    throw new Error("boolean_query invalida retornada pela IA.");
  }

  const plan = Array.isArray(parsed.scraping_plan)
    ? parsed.scraping_plan.filter((item): item is string => typeof item === "string" && !!item.trim())
    : [];

  return {
    boolean_query: cleanText(parsed.boolean_query),
    scraping_plan: plan.slice(0, 8),
  };
}

function scoreCandidateFallback(requirementsRaw: string, answers: string): ScoreResult {
  const reqTokens = normalizeTokens(requirementsRaw);
  const ansTokens = new Set(normalizeTokens(answers));

  if (reqTokens.length === 0) {
    return {
      score: 50,
      justification: "Nao foi possivel extrair requisitos tecnicos para comparacao automatica.",
    };
  }

  const uniqueReq = Array.from(new Set(reqTokens));
  const matched = uniqueReq.filter((token) => ansTokens.has(token));
  const ratio = matched.length / uniqueReq.length;
  const score = Math.max(0, Math.min(100, Math.round(ratio * 100)));

  const topMatches = matched.slice(0, 6).join(", ");
  const justification =
    matched.length === 0
      ? "A resposta nao apresentou aderencia tecnica clara aos requisitos extraidos da vaga."
      : `A resposta cobre ${matched.length} de ${uniqueReq.length} termos tecnicos extraidos. Principais aderencias: ${topMatches}.`;

  return { score, justification };
}

function parseScoreJson(raw: string): ScoreResult {
  const parsed = JSON.parse(extractJsonObject(raw)) as Partial<ScoreResult>;

  if (typeof parsed.score !== "number" || Number.isNaN(parsed.score)) {
    throw new Error("Score invalido retornado pela IA.");
  }

  if (typeof parsed.justification !== "string" || !parsed.justification.trim()) {
    throw new Error("Justificativa invalida retornada pela IA.");
  }

  return {
    score: Math.max(0, Math.min(100, Math.round(parsed.score))),
    justification: cleanText(parsed.justification),
  };
}

function aiProviderOrder(): Array<"groq" | "ollama" | "openai"> {
  const provider = (process.env.AI_PROVIDER ?? "auto").toLowerCase();

  if (provider === "groq") {
    return ["groq"];
  }

  if (provider === "ollama") {
    return ["ollama"];
  }

  if (provider === "openai") {
    return ["openai"];
  }

  return ["groq", "ollama", "openai"];
}

async function tryGroqBooleanQuery(
  jobTitle: string,
  requirementsRaw: string,
): Promise<HuntingJsonResult | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;

  const model = process.env.GROQ_MODEL ?? "llama-3.1-8b-instant";

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            "You are an expert technical recruiter. Return only valid JSON with keys boolean_query (string) and scraping_plan (array of short strings).",
        },
        {
          role: "user",
          content:
            `Job title: ${jobTitle}\nRequirements:\n${requirementsRaw}\n\n` +
            `Return exactly this JSON shape: {"boolean_query":"...","scraping_plan":["step1","step2"]}`,
        },
      ],
    }),
  });

  if (!response.ok) {
    return null;
  }

  const data = (await response.json()) as OpenAIResponse;
  const content = data.choices?.[0]?.message?.content;
  if (!content) return null;

  try {
    return parseHuntingJson(content);
  } catch {
    return null;
  }
}

async function tryOllamaBooleanQuery(
  jobTitle: string,
  requirementsRaw: string,
): Promise<HuntingJsonResult | null> {
  const model = process.env.OLLAMA_MODEL ?? "qwen2.5:3b";
  const baseUrl = process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434";

  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      messages: [
        {
          role: "system",
          content:
            "You are an expert technical recruiter. Return only valid JSON with keys boolean_query (string) and scraping_plan (array of short strings).",
        },
        {
          role: "user",
          content:
            `Job title: ${jobTitle}\nRequirements:\n${requirementsRaw}\n\n` +
            `Return exactly this JSON shape: {"boolean_query":"...","scraping_plan":["step1","step2"]}`,
        },
      ],
    }),
  });

  if (!response.ok) {
    return null;
  }

  const data = (await response.json()) as OllamaResponse;
  const content = data.message?.content ? data.message.content : "";
  if (!content) return null;

  try {
    return parseHuntingJson(content);
  } catch {
    return null;
  }
}

async function tryOpenAIBooleanQuery(
  jobTitle: string,
  requirementsRaw: string,
): Promise<HuntingJsonResult | null> {
  const openAiKey = process.env.OPENAI_API_KEY;
  if (!openAiKey) return null;

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${openAiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            "You are an expert technical recruiter. Return only valid JSON with keys boolean_query (string) and scraping_plan (array of short strings).",
        },
        {
          role: "user",
          content:
            `Job title: ${jobTitle}\nRequirements:\n${requirementsRaw}\n\n` +
            `Return exactly this JSON shape: {"boolean_query":"...","scraping_plan":["step1","step2"]}`,
        },
      ],
    }),
  });

  if (!response.ok) {
    const err = (await response.json().catch(() => ({}))) as OpenAIResponse;
    if (err.error?.code === "insufficient_quota") {
      return null;
    }
    return null;
  }

  const data = (await response.json()) as OpenAIResponse;
  const content = data.choices?.[0]?.message?.content;
  if (!content) return null;

  try {
    return parseHuntingJson(content);
  } catch {
    return null;
  }
}

async function tryOllamaCandidateScore(
  requirementsRaw: string,
  answers: string,
): Promise<ScoreResult | null> {
  const model = process.env.OLLAMA_MODEL ?? "qwen2.5:3b";
  const baseUrl = process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434";

  const prompt = `Voce e um recrutador tecnico. Compare os requisitos da vaga ${requirementsRaw} com a resposta do candidato ${answers}. Atribua uma nota de 0 a 100 baseada na compatibilidade tecnica. Retorne APENAS um objeto JSON no formato: {"score": 85, "justification": "breve explicacao"}`;

  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      messages: [
        {
          role: "system",
          content:
            "Retorne apenas JSON valido com os campos score (numero) e justification (string).",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
    }),
  });

  if (!response.ok) {
    return null;
  }

  const data = (await response.json()) as OllamaResponse;
  const content = data.message?.content;
  if (!content) return null;

  try {
    return parseScoreJson(content);
  } catch {
    return null;
  }
}

async function tryGroqCandidateScore(
  requirementsRaw: string,
  answers: string,
): Promise<ScoreResult | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;

  const model = process.env.GROQ_MODEL ?? "llama-3.1-8b-instant";

  const prompt = `Voce e um recrutador tecnico. Compare os requisitos da vaga ${requirementsRaw} com a resposta do candidato ${answers}. Atribua uma nota de 0 a 100 baseada na compatibilidade tecnica. Retorne APENAS um objeto JSON no formato: {"score": 85, "justification": "breve explicacao"}`;

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            "Retorne apenas JSON valido com os campos score (numero) e justification (string).",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
    }),
  });

  if (!response.ok) {
    return null;
  }

  const data = (await response.json()) as OpenAIResponse;
  const content = data.choices?.[0]?.message?.content;
  if (!content) return null;

  try {
    return parseScoreJson(content);
  } catch {
    return null;
  }
}

async function tryOpenAICandidateScore(
  requirementsRaw: string,
  answers: string,
): Promise<ScoreResult | null> {
  const openAiKey = process.env.OPENAI_API_KEY;
  if (!openAiKey) return null;

  const prompt = `Voce e um recrutador tecnico. Compare os requisitos da vaga ${requirementsRaw} com a resposta do candidato ${answers}. Atribua uma nota de 0 a 100 baseada na compatibilidade tecnica. Retorne APENAS um objeto JSON no formato: {"score": 85, "justification": "breve explicacao"}`;

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${openAiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            "Retorne apenas JSON valido com os campos score (numero) e justification (string).",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
    }),
  });

  if (!response.ok) {
    return null;
  }

  const data = (await response.json()) as OpenAIResponse;
  const content = data.choices?.[0]?.message?.content;
  if (!content) return null;

  try {
    return parseScoreJson(content);
  } catch {
    return null;
  }
}

export async function generateBooleanQuery(
  jobTitle: string,
  topics: StrategicTopics,
): Promise<BooleanQueryResult> {
  const requirementsRaw = formatStrategicTopics(topics);
  const providerOrder = aiProviderOrder();

  for (const provider of providerOrder) {
    if (provider === "groq") {
      const groqResult = await tryGroqBooleanQuery(jobTitle, requirementsRaw);
      if (groqResult) {
        return {
          booleanQuery: groqResult.boolean_query,
          scrapingPlan: groqResult.scraping_plan,
          requirementsRaw,
          provider: "groq",
          message: "String booleana gerada com Groq (nuvem).",
        };
      }
    }

    if (provider === "ollama") {
      const ollamaResult = await tryOllamaBooleanQuery(jobTitle, requirementsRaw);
      if (ollamaResult) {
        return {
          booleanQuery: ollamaResult.boolean_query,
          scrapingPlan: ollamaResult.scraping_plan,
          requirementsRaw,
          provider: "ollama",
          message: "String booleana gerada com Ollama local.",
        };
      }
    }

    if (provider === "openai") {
      const openAiResult = await tryOpenAIBooleanQuery(jobTitle, requirementsRaw);
      if (openAiResult) {
        return {
          booleanQuery: openAiResult.boolean_query,
          scrapingPlan: openAiResult.scraping_plan,
          requirementsRaw,
          provider: "openai",
          message: "String booleana gerada com OpenAI.",
        };
      }
    }
  }

  return {
    booleanQuery: buildBooleanFallbackQuery(jobTitle, requirementsRaw),
    scrapingPlan: buildFallbackScrapingPlan(jobTitle, topics),
    requirementsRaw,
    provider: "fallback",
    message:
      "Nao foi possivel usar provedor de IA. Geramos uma string booleana heuristica para manter o fluxo funcionando.",
  };
}

export async function scoreCandidateAnswer(
  requirementsRaw: string,
  answers: string,
): Promise<CandidateScoreResult> {
  const providerOrder = aiProviderOrder();

  for (const provider of providerOrder) {
    if (provider === "groq") {
      const groqResult = await tryGroqCandidateScore(requirementsRaw, answers);
      if (groqResult) {
        return {
          ...groqResult,
          provider: "groq",
          message: "Avaliacao realizada com Groq (nuvem).",
        };
      }
    }

    if (provider === "ollama") {
      const ollamaResult = await tryOllamaCandidateScore(requirementsRaw, answers);
      if (ollamaResult) {
        return {
          ...ollamaResult,
          provider: "ollama",
          message: "Avaliacao realizada com Ollama local.",
        };
      }
    }

    if (provider === "openai") {
      const openAiResult = await tryOpenAICandidateScore(requirementsRaw, answers);
      if (openAiResult) {
        return {
          ...openAiResult,
          provider: "openai",
          message: "Avaliacao realizada com OpenAI.",
        };
      }
    }
  }

  const fallbackScore = scoreCandidateFallback(requirementsRaw, answers);
  return {
    ...fallbackScore,
    provider: "fallback",
    message: "Avaliacao realizada em modo heuristico por indisponibilidade de IA externa.",
  };
}
