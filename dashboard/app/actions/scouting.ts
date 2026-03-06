"use server";

import "server-only";
import { createClient } from "@supabase/supabase-js";
import { type StrategicTopics } from "@/lib/hunting";
import { scoreCandidateAnswer } from "@/lib/ai";

type ScrapeInput = {
  campaignId: number | string;
  booleanQuery: string;
  topics: StrategicTopics;
};

export type ScoutedCandidate = {
  id?: number | string;
  full_name: string;
  current_job_title: string;
  current_company: string;
  linkedin_profile_url: string;
  profile_summary: string;
  ai_score?: number | null;
  ai_reason?: string | null;
};

type AnalyzeInput = {
  candidateId: number | string;
  campaignId: number | string;
  profileSummary: string;
  topics: StrategicTopics;
};

type GenericScrapePayload = {
  query: string;
  limit: number;
  source: "linkedin";
  context_topics: StrategicTopics;
};

type ApifyRunResponse = {
  data?: {
    defaultDatasetId?: string;
    status?: string;
  };
};

function getSupabaseCredentials() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error("Variaveis de ambiente do Supabase nao configuradas.");
  }

  return { url, key };
}

function normalizeString(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim();
}

function toAbsoluteLinkedinUrl(input: string): string {
  const raw = normalizeString(input);
  if (!raw) return "";

  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    return raw;
  }

  if (raw.includes("linkedin.com")) {
    return `https://${raw.replace(/^\/+/, "")}`;
  }

  return `https://www.linkedin.com/in/${raw.replace(/^\/+/, "")}`;
}

function sanitizeProfile(input: Partial<ScoutedCandidate>): ScoutedCandidate | null {
  const fullName = normalizeString(input.full_name);
  const currentTitle = normalizeString(input.current_job_title);
  const currentCompany = normalizeString(input.current_company);
  const rawProfileUrl = normalizeString(input.linkedin_profile_url);
  const profileUrl = toAbsoluteLinkedinUrl(rawProfileUrl);
  const summary = normalizeString(input.profile_summary);

  if (!fullName || !profileUrl) {
    return null;
  }

  return {
    full_name: fullName,
    current_job_title: currentTitle || "Nao informado",
    current_company: currentCompany || "Nao informado",
    linkedin_profile_url: profileUrl,
    profile_summary: summary || "Resumo indisponivel.",
    ai_score: null,
    ai_reason: null,
  };
}

function parseCandidatesFromResponse(raw: unknown): ScoutedCandidate[] {
  const candidateRoots: unknown[] = [];

  if (Array.isArray(raw)) {
    candidateRoots.push(...raw);
  }

  if (raw && typeof raw === "object") {
    const data = raw as Record<string, unknown>;

    const possibleArrays = [
      data.results,
      data.items,
      data.profiles,
      data.data,
      data.candidates,
      data.people,
    ];

    for (const item of possibleArrays) {
      if (Array.isArray(item)) {
        candidateRoots.push(...item);
      }
    }
  }

  const mapped = candidateRoots
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const value = item as Record<string, unknown>;

      return sanitizeProfile({
        full_name:
          normalizeString(value.full_name) ||
          `${normalizeString(value.first_name)} ${normalizeString(value.last_name)}`.trim(),
        current_job_title:
          normalizeString(value.current_job_title) || normalizeString(value.occupation) || normalizeString(value.headline),
        current_company:
          normalizeString(value.current_company) ||
          normalizeString(value.current_company_name) ||
          normalizeString(value.company),
        linkedin_profile_url:
          normalizeString(value.linkedin_profile_url) ||
          normalizeString(value.profile_url) ||
          normalizeString(value.public_identifier),
        profile_summary:
          normalizeString(value.profile_summary) ||
          normalizeString(value.summary) ||
          normalizeString(value.about),
      });
    })
    .filter((item): item is ScoutedCandidate => !!item);

  const uniqueByUrl = new Map<string, ScoutedCandidate>();
  for (const candidate of mapped) {
    uniqueByUrl.set(candidate.linkedin_profile_url, candidate);
  }

  return Array.from(uniqueByUrl.values()).slice(0, 24);
}

function mapApifyItemsToCandidates(items: unknown[]): ScoutedCandidate[] {
  const mapped = items
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const value = item as Record<string, unknown>;

      return sanitizeProfile({
        full_name:
          normalizeString(value.full_name) ||
          normalizeString(value.fullName) ||
          `${normalizeString(value.first_name || value.firstName)} ${normalizeString(value.last_name || value.lastName)}`.trim(),
        current_job_title:
          normalizeString(value.current_job_title) ||
          normalizeString(value.jobTitle) ||
          normalizeString(value.headline) ||
          normalizeString(value.occupation),
        current_company:
          normalizeString(value.current_company) ||
          normalizeString(value.currentCompanyName) ||
          normalizeString(value.companyName) ||
          normalizeString(value.company),
        linkedin_profile_url:
          normalizeString(value.linkedin_profile_url) ||
          normalizeString(value.linkedinUrl) ||
          normalizeString(value.profileUrl) ||
          normalizeString(value.url),
        profile_summary:
          normalizeString(value.profile_summary) ||
          normalizeString(value.summary) ||
          normalizeString(value.about),
      });
    })
    .filter((item): item is ScoutedCandidate => !!item);

  const uniqueByUrl = new Map<string, ScoutedCandidate>();
  for (const candidate of mapped) {
    uniqueByUrl.set(candidate.linkedin_profile_url, candidate);
  }

  return Array.from(uniqueByUrl.values());
}

function deriveApifyMaxResults(defaultValue = 10): number {
  const raw = Number.parseInt(process.env.APIFY_MAX_RESULTS ?? "", 10);
  if (!Number.isFinite(raw) || raw <= 0) return defaultValue;
  return Math.min(raw, 50);
}

function decodeHtmlEntity(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function extractLinkedinUrlsFromDuckduckgoHtml(html: string): string[] {
  const found: string[] = [];

  for (const match of html.matchAll(/uddg=([^"'&>\s]+)/gi)) {
    const encoded = normalizeString(match[1]);
    if (!encoded) continue;
    const decoded = decodeURIComponent(encoded);
    if (!decoded.includes("linkedin.com/in/")) continue;
    found.push(decoded);
  }

  for (const match of html.matchAll(/https?:\/\/[^"'\s<>]+/gi)) {
    const candidate = decodeHtmlEntity(match[0]);
    if (!candidate.includes("linkedin.com/in/")) continue;
    found.push(candidate);
  }

  const normalized = found
    .map((url) => url.replace(/\/$/, ""))
    .map((url) => toAbsoluteLinkedinUrl(url))
    .filter((url) => url.includes("linkedin.com/in/"));

  return Array.from(new Set(normalized));
}

async function discoverLinkedinUrlsFromWeb(query: string, limit: number): Promise<string[]> {
  const searchQuery = `site:linkedin.com/in ${query}`;
  const url = `https://duckduckgo.com/html/?q=${encodeURIComponent(searchQuery)}`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      "User-Agent": "Mozilla/5.0",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    return [];
  }

  const html = await response.text();
  return extractLinkedinUrlsFromDuckduckgoHtml(html).slice(0, limit);
}

async function fetchViaApify(payload: GenericScrapePayload): Promise<ScoutedCandidate[]> {
  const token = process.env.APIFY_API_TOKEN;
  const actorId = process.env.APIFY_ACTOR_ID;

  if (!token || !actorId) {
    throw new Error("Configure APIFY_API_TOKEN e APIFY_ACTOR_ID para usar Apify.");
  }

  const maxItems = Math.min(payload.limit, deriveApifyMaxResults(10));
  const waitSecs = Number.parseInt(process.env.APIFY_WAIT_FOR_FINISH_SECS ?? "120", 10);
  const waitForFinish = Number.isFinite(waitSecs) && waitSecs > 0 ? waitSecs : 120;

  const apifyInput: Record<string, unknown> = {
    query: payload.query,
    search: payload.query,
    searchQuery: payload.query,
    keywords: payload.query,
    limit: maxItems,
    maxItems,
    maxResults: maxItems,
    maxProfiles: maxItems,
    contextTopics: payload.context_topics,
  };

  const urlListJson = process.env.APIFY_PROFILE_URLS_JSON;
  let hasExplicitProfileUrls = false;

  if (urlListJson) {
    try {
      const parsed = JSON.parse(urlListJson) as unknown;
      if (Array.isArray(parsed)) {
        const profileUrls = parsed.slice(0, maxItems);
        apifyInput.linkedin_profile_urls = profileUrls;
        apifyInput.profileUrls = profileUrls;
        hasExplicitProfileUrls = profileUrls.length > 0;
      }
    } catch {
      // Ignore invalid JSON and continue with query-driven fields.
    }
  }

  if (!hasExplicitProfileUrls) {
    const discovered = await discoverLinkedinUrlsFromWeb(payload.query, maxItems);
    if (discovered.length > 0) {
      apifyInput.linkedin_profile_urls = discovered;
      apifyInput.profileUrls = discovered;
      hasExplicitProfileUrls = true;
    }
  }

  const runUrl = `https://api.apify.com/v2/acts/${encodeURIComponent(actorId)}/runs?token=${encodeURIComponent(token)}&waitForFinish=${waitForFinish}`;

  const runResponse = await fetch(runUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(apifyInput),
    cache: "no-store",
  });

  if (!runResponse.ok) {
    const details = await runResponse.text().catch(() => "");

    if (details.toLowerCase().includes("profileurls") && !hasExplicitProfileUrls) {
      throw new Error(
        "Seu actor Apify exige profileUrls e nao conseguimos descobrir links automaticamente. Defina APIFY_PROFILE_URLS_JSON com ate 10 URLs de perfis do LinkedIn.",
      );
    }

    throw new Error(details || "Falha ao iniciar actor no Apify.");
  }

  const runData = (await runResponse.json()) as ApifyRunResponse;
  const datasetId = runData.data?.defaultDatasetId;

  if (!datasetId) {
    throw new Error("Apify nao retornou dataset da execucao.");
  }

  const datasetUrl = `https://api.apify.com/v2/datasets/${encodeURIComponent(datasetId)}/items?clean=true&limit=${maxItems}`;
  const datasetResponse = await fetch(datasetUrl, {
    method: "GET",
    cache: "no-store",
  });

  if (!datasetResponse.ok) {
    const details = await datasetResponse.text().catch(() => "");
    throw new Error(details || "Falha ao ler resultados do dataset Apify.");
  }

  const items = (await datasetResponse.json()) as unknown;
  if (!Array.isArray(items)) {
    return [];
  }

  return mapApifyItemsToCandidates(items).slice(0, maxItems);
}

function parseLinkedinUrlsFromResponse(raw: unknown): string[] {
  const urls: string[] = [];

  if (raw && typeof raw === "object") {
    const data = raw as Record<string, unknown>;
    const possible = [
      data.profile_urls,
      data.linkedin_profile_urls,
      data.urls,
      data.results,
      data.items,
      data.data,
      data.profiles,
      data.people,
    ];

    for (const entry of possible) {
      if (!Array.isArray(entry)) continue;
      for (const item of entry) {
        if (typeof item === "string") {
          const normalized = toAbsoluteLinkedinUrl(item);
          if (normalized) urls.push(normalized);
          continue;
        }

        if (item && typeof item === "object") {
          const value = item as Record<string, unknown>;
          const maybeUrl =
            normalizeString(value.linkedin_profile_url) ||
            normalizeString(value.profile_url) ||
            normalizeString(value.url) ||
            normalizeString(value.public_identifier);

          const normalized = toAbsoluteLinkedinUrl(maybeUrl);
          if (normalized) urls.push(normalized);
        }
      }
    }
  }

  return Array.from(new Set(urls)).slice(0, 24);
}

function buildProxycurlSearchUrl(baseUrl: string, query: string, limit: number): string {
  const url = new URL(baseUrl);
  url.searchParams.set("keywords", query);
  url.searchParams.set("page_size", String(limit));
  return url.toString();
}

async function fetchProxycurlProfile(
  profileUrl: string,
  key: string,
): Promise<ScoutedCandidate | null> {
  const profileEndpoint =
    process.env.PROXYCURL_PROFILE_URL ?? "https://nubela.co/proxycurl/api/v2/linkedin";

  const endpoint = new URL(profileEndpoint);
  endpoint.searchParams.set("url", profileUrl);

  const response = await fetch(endpoint.toString(), {
    method: "GET",
    headers: {
      Authorization: `Bearer ${key}`,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    return null;
  }

  const raw = (await response.json()) as Record<string, unknown>;

  return sanitizeProfile({
    full_name:
      normalizeString(raw.full_name) ||
      `${normalizeString(raw.first_name)} ${normalizeString(raw.last_name)}`.trim(),
    current_job_title:
      normalizeString(raw.current_job_title) ||
      normalizeString(raw.occupation) ||
      normalizeString(raw.headline),
    current_company:
      normalizeString(raw.current_company_name) ||
      normalizeString(raw.current_company) ||
      normalizeString(raw.company),
    linkedin_profile_url: profileUrl,
    profile_summary: normalizeString(raw.summary) || normalizeString(raw.description),
  });
}

async function fetchViaGenericProvider(
  url: string,
  key: string,
  payload: GenericScrapePayload,
): Promise<ScoutedCandidate[]> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(details || "LinkedIn inacessivel no momento.");
  }

  const rawData = (await response.json()) as unknown;
  return parseCandidatesFromResponse(rawData);
}

async function fetchViaProxycurl(
  searchUrl: string,
  key: string,
  payload: GenericScrapePayload,
): Promise<ScoutedCandidate[]> {
  const method = (process.env.PROXYCURL_SEARCH_METHOD ?? "GET").toUpperCase();

  const response =
    method === "POST"
      ? await fetch(searchUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            keywords: payload.query,
            query: payload.query,
            page_size: payload.limit,
          }),
          cache: "no-store",
        })
      : await fetch(buildProxycurlSearchUrl(searchUrl, payload.query, payload.limit), {
          method: "GET",
          headers: {
            Authorization: `Bearer ${key}`,
          },
          cache: "no-store",
        });

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(details || "LinkedIn inacessivel no momento.");
  }

  const rawData = (await response.json()) as unknown;
  const directCandidates = parseCandidatesFromResponse(rawData);
  if (directCandidates.length > 0) {
    return directCandidates;
  }

  const urls = parseLinkedinUrlsFromResponse(rawData);
  if (urls.length === 0) {
    return [];
  }

  const enriched = await Promise.all(
    urls.slice(0, payload.limit).map((url) => fetchProxycurlProfile(url, key)),
  );

  return enriched.filter((item): item is ScoutedCandidate => !!item);
}

async function fetchCandidatesFromProvider(payload: GenericScrapePayload): Promise<ScoutedCandidate[]> {
  if (process.env.APIFY_API_TOKEN && process.env.APIFY_ACTOR_ID) {
    return fetchViaApify(payload);
  }

  const genericUrl = process.env.SCRAPING_PROVIDER_URL;
  const genericKey = process.env.SCRAPING_PROVIDER_API_KEY;

  if (genericUrl && genericKey) {
    return fetchViaGenericProvider(genericUrl, genericKey, payload);
  }

  const proxycurlKey = process.env.PROXYCURL_API_KEY;
  const proxycurlSearchUrl = process.env.PROXYCURL_SEARCH_URL;

  if (proxycurlKey && proxycurlSearchUrl) {
    return fetchViaProxycurl(proxycurlSearchUrl, proxycurlKey, payload);
  }

  throw new Error(
    "Configure APIFY_API_TOKEN + APIFY_ACTOR_ID, ou SCRAPING_PROVIDER_URL + SCRAPING_PROVIDER_API_KEY, ou PROXYCURL_SEARCH_URL + PROXYCURL_API_KEY.",
  );
}

function buildTempEmail(linkedinUrl: string): string {
  const slug = linkedinUrl
    .toLowerCase()
    .replace(/https?:\/\//g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 52);

  return `scout-${slug || "candidate"}@talentq.local`;
}

export async function runDeepScraping(input: ScrapeInput): Promise<{ candidates: ScoutedCandidate[] }> {
  const query = normalizeString(input.booleanQuery);

  if (!query) {
    throw new Error("Boolean query ausente para iniciar scraping.");
  }

  const candidates = await fetchCandidatesFromProvider({
    query,
    limit: deriveApifyMaxResults(24),
    source: "linkedin",
    context_topics: input.topics,
  });

  if (candidates.length === 0) {
    return { candidates: [] };
  }

  const { url, key } = getSupabaseCredentials();
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: existingRows } = await supabase
    .from("candidates_responses")
    .select("email")
    .eq("campaign_id", input.campaignId)
    .limit(500);

  const existingEmails = new Set(
    (existingRows ?? [])
      .map((row) => normalizeString((row as { email?: string }).email))
      .filter(Boolean),
  );

  for (const candidate of candidates) {
    const email = buildTempEmail(candidate.linkedin_profile_url);
    if (existingEmails.has(email)) {
      continue;
    }

    await supabase.from("candidates_responses").insert({
      campaign_id: input.campaignId,
      full_name: candidate.full_name,
      email,
      answers: JSON.stringify({
        source: "linkedin",
        current_job_title: candidate.current_job_title,
        current_company: candidate.current_company,
        linkedin_profile_url: candidate.linkedin_profile_url,
        profile_summary: candidate.profile_summary,
      }),
      ai_score: null,
      ai_justification: null,
    });

    existingEmails.add(email);
  }

  const { data: savedRows } = await supabase
    .from("candidates_responses")
    .select("id, full_name, answers, ai_score, ai_justification")
    .eq("campaign_id", input.campaignId)
    .order("id", { ascending: false })
    .limit(120);

  const byName = new Map<string, { id: number | string; ai_score: number | null; ai_justification: string | null }>();

  for (const row of savedRows ?? []) {
    const item = row as {
      id: number | string;
      full_name: string;
      ai_score: number | null;
      ai_justification?: string | null;
    };

    if (!byName.has(item.full_name)) {
      byName.set(item.full_name, {
        id: item.id,
        ai_score: item.ai_score,
        ai_justification: item.ai_justification ?? null,
      });
    }
  }

  return {
    candidates: candidates.map((candidate) => {
      const db = byName.get(candidate.full_name);
      return {
        ...candidate,
        id: db?.id,
        ai_score: db?.ai_score ?? null,
        ai_reason: db?.ai_justification ?? null,
      };
    }),
  };
}

export async function analyzeScoutedCandidateWithOllama(input: AnalyzeInput): Promise<{ score: number; reason: string }> {
  const requirements = [
    `Hard Skills & Stack: ${input.topics.hardSkillsStack}`,
    `Senioridade & Autonomia: ${input.topics.seniorityContext}`,
    `KPIs & Entregas: ${input.topics.keyDeliverablesKpis}`,
    `Cultura & Soft Skills: ${input.topics.cultureSoftSkills}`,
    `Diferenciais: ${input.topics.niceToHave}`,
  ].join("\n");

  const parsed = await scoreCandidateAnswer(requirements, input.profileSummary);

  const { url, key } = getSupabaseCredentials();
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  await supabase
    .from("candidates_responses")
    .update({ ai_score: parsed.score, ai_justification: parsed.justification })
    .eq("id", input.candidateId)
    .eq("campaign_id", input.campaignId);

  return { score: parsed.score, reason: parsed.justification };
}
