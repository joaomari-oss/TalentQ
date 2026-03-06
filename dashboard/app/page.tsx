"use client";

import { type ComponentType, FormEvent, useMemo, useState } from "react";
import { analyzeScoutedCandidateWithOllama, runDeepScraping, type ScoutedCandidate } from "@/app/actions/scouting";
import Alert from "@/components/ui/Alert";
import AppShell from "@/components/ui/AppShell";
import Badge from "@/components/ui/Badge";
import { ActionButton } from "@/components/ui/Button";
import Panel from "@/components/ui/Panel";
import Toast from "@/components/ui/Toast";
import {
  ArrowUpRight,
  BriefcaseBusiness,
  BrainCircuit,
  CircleDashed,
  Gem,
  Handshake,
  Rocket,
  Sparkles,
  Wrench,
} from "lucide-react";
import { type StrategicTopics } from "@/lib/hunting";

type HuntingResult = {
  campaignId: number | string;
  booleanQuery: string;
  scrapingPlan: string[];
  topics: StrategicTopics;
  provider?: string;
};

type ApiResponse = {
  campaignId: number | string;
  booleanQuery: string;
  scrapingPlan?: string[];
  message: string;
  provider?: string;
};

type ToastState = {
  tone: "error" | "info" | "success";
  message: string;
};

type TopicConfig = {
  key: keyof StrategicTopics;
  title: string;
  placeholder: string;
  icon: ComponentType<{ className?: string }>;
};

const topicConfig: TopicConfig[] = [
  {
    key: "hardSkillsStack",
    title: "Hard Skills & Stack",
    placeholder: "Ex: Python, SQL, Spark, AWS, Airflow, Docker...",
    icon: Wrench,
  },
  {
    key: "seniorityContext",
    title: "Senioridade & Contexto",
    placeholder: "Ex: Senior/Lead, autonomia para decidir arquitetura e liderar squad...",
    icon: BriefcaseBusiness,
  },
  {
    key: "keyDeliverablesKpis",
    title: "Principais Entregas (KPIs)",
    placeholder: "Ex: Reduzir churn 20%, aumentar conversao 15% nos primeiros 90 dias...",
    icon: Rocket,
  },
  {
    key: "cultureSoftSkills",
    title: "Cultura & Soft Skills",
    placeholder: "Ex: ownership, colaboracao, comunicacao executiva e orientacao a dados...",
    icon: Handshake,
  },
  {
    key: "niceToHave",
    title: "Diferenciais (Nice to have)",
    placeholder: "Ex: experiencia em startup SaaS B2B, IA aplicada, ingles avancado...",
    icon: Gem,
  },
];

const initialTopics: StrategicTopics = {
  hardSkillsStack: "",
  seniorityContext: "",
  keyDeliverablesKpis: "",
  cultureSoftSkills: "",
  niceToHave: "",
};

function ResultCard({
  result,
  copied,
  onCopy,
}: {
  result: HuntingResult;
  copied: boolean;
  onCopy: () => Promise<void>;
}) {
  return (
    <Panel className="mt-8 rounded-[16px] bg-[#1E293B]/85 shadow-[0_10px_30px_rgba(2,6,23,0.4)] tq-enter tq-delay-2 transition-all duration-500 ease-in-out">
      <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.08em] text-[#E2E8F0]">
        <Sparkles className="h-4 w-4" />
        Resultado Smart Hunting
      </div>

      <p className="mt-3 rounded-xl border border-slate-700 bg-slate-950/80 p-4 text-sm leading-relaxed text-slate-100">
        {result.booleanQuery}
      </p>

      <div className="mt-4">
        <p className="text-xs uppercase tracking-[0.08em] text-slate-300">Plano de Scraping</p>
        <ul className="mt-2 space-y-2">
          {result.scrapingPlan.map((step, index) => (
            <li
              key={`${step}-${index}`}
              className="rounded-lg border border-slate-700 bg-slate-950/65 px-3 py-2 text-sm text-slate-200"
            >
              {step}
            </li>
          ))}
        </ul>
      </div>

      <ActionButton onClick={onCopy} className="mt-4 px-4 py-2">
        {copied ? "Copiado!" : "Copiar para o Clipboard"}
      </ActionButton>

      {result.provider && (
        <p className="mt-3 text-xs text-slate-300">Processado por: {result.provider}</p>
      )}
    </Panel>
  );
}

function scoreTone(score: number) {
  if (score >= 80) return "success" as const;
  if (score >= 50) return "warning" as const;
  return "neutral" as const;
}

function CircularScore({ score }: { score: number }) {
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const dashoffset = circumference - (score / 100) * circumference;

  const colorClass = score >= 80 ? "stroke-emerald-400" : score >= 50 ? "stroke-amber-400" : "stroke-slate-400";

  return (
    <div className="relative h-12 w-12">
      <svg viewBox="0 0 48 48" className="h-12 w-12 -rotate-90">
        <circle cx="24" cy="24" r={radius} className="fill-none stroke-slate-700" strokeWidth="4" />
        <circle
          cx="24"
          cy="24"
          r={radius}
          className={`fill-none ${colorClass}`}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashoffset}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-[10px] font-semibold text-slate-100">
        {score}
      </div>
    </div>
  );
}

function candidateSummary(candidate: ScoutedCandidate) {
  return `${candidate.current_job_title} em ${candidate.current_company}. ${candidate.profile_summary}`;
}

function CandidateCard({
  candidate,
  index,
  loading,
  onAnalyze,
}: {
  candidate: ScoutedCandidate;
  index: number;
  loading: boolean;
  onAnalyze: () => Promise<void>;
}) {
  return (
    <article
      className="rounded-[12px] border border-slate-600/45 bg-[#1E293B] p-4 shadow-[0_8px_24px_rgba(2,6,23,0.35)] tq-enter"
      style={{ animationDelay: `${Math.min(index * 70, 420)}ms` }}
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-[#C8D0DA]">{candidate.full_name}</h3>
          <p className="mt-1 text-xs text-slate-300">{candidate.current_company}</p>
        </div>

        <a
          href={candidate.linkedin_profile_url}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg border border-slate-500/60 p-1.5 text-slate-200 transition hover:bg-slate-800"
          aria-label={`Abrir LinkedIn de ${candidate.full_name}`}
        >
          <ArrowUpRight className="h-4 w-4" />
        </a>
      </header>

      <div className="mt-3 flex items-center justify-between gap-2">
        <Badge tone={candidate.ai_score ? scoreTone(candidate.ai_score) : "neutral"}>
          {candidate.current_job_title}
        </Badge>

        {typeof candidate.ai_score === "number" ? (
          <CircularScore score={candidate.ai_score} />
        ) : (
          <div className="text-xs text-slate-400">Sem score</div>
        )}
      </div>

      <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-slate-200">{candidate.profile_summary}</p>

      {loading ? (
        <div className="mt-4 rounded-xl border border-slate-600/50 bg-slate-900/65 p-3">
          <div className="h-3 w-2/3 animate-pulse rounded bg-slate-700" />
          <div className="mt-2 h-3 w-full animate-pulse rounded bg-slate-700" />
          <div className="mt-2 h-3 w-5/6 animate-pulse rounded bg-slate-700" />
        </div>
      ) : (
        <ActionButton onClick={onAnalyze} className="mt-4 w-full px-4 py-2 text-xs font-semibold">
          Analisar com Ollama
        </ActionButton>
      )}

      {candidate.ai_reason && (
        <p className="mt-3 rounded-lg border border-slate-600/45 bg-slate-950/60 p-2.5 text-xs text-slate-200">
          {candidate.ai_reason}
        </p>
      )}
    </article>
  );
}

export default function HomePage() {
  const [jobTitle, setJobTitle] = useState("");
  const [topics, setTopics] = useState<StrategicTopics>(initialTopics);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [infoMessage, setInfoMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [result, setResult] = useState<HuntingResult | null>(null);
  const [scoutedCandidates, setScoutedCandidates] = useState<ScoutedCandidate[]>([]);
  const [isScraping, setIsScraping] = useState(false);
  const [analyzingId, setAnalyzingId] = useState<number | string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, boolean>>({});
  const [shakeForm, setShakeForm] = useState(false);

  const hasCandidates = scoutedCandidates.length > 0;

  const orderedCandidates = useMemo(
    () => [...scoutedCandidates].sort((a, b) => (b.ai_score ?? -1) - (a.ai_score ?? -1)),
    [scoutedCandidates],
  );

  function triggerShake() {
    setShakeForm(false);
    requestAnimationFrame(() => setShakeForm(true));
    setTimeout(() => setShakeForm(false), 360);
  }

  function setTopicValue(key: keyof StrategicTopics, value: string) {
    setTopics((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => ({ ...prev, [key]: false }));
  }

  function startProgress() {
    setProgress(8);

    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 88) return prev;
        return prev + Math.max(2, Math.round((88 - prev) * 0.18));
      });
    }, 260);

    return interval;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setInfoMessage("");
    setCopied(false);
    setScoutedCandidates([]);

    const nextErrors: Record<string, boolean> = {
      jobTitle: !jobTitle.trim(),
    };

    for (const section of topicConfig) {
      nextErrors[section.key] = !topics[section.key].trim();
    }

    setFieldErrors(nextErrors);

    if (Object.values(nextErrors).some(Boolean)) {
      setErrorMessage("Preencha os campos obrigatorios para continuar.");
      triggerShake();
      return;
    }

    setLoading(true);
    const progressInterval = startProgress();

    try {
      const response = await fetch("/api/hunting", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          jobTitle,
          topics,
        }),
      });

      const data: Partial<ApiResponse> & { error?: string } = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Nao foi possivel gerar a string agora. Por favor, tente novamente.");
      }

      if (!data.booleanQuery || !data.scrapingPlan || data.campaignId === undefined) {
        throw new Error("Nao foi possivel gerar a string agora. Por favor, tente novamente.");
      }

      setProgress(100);

      setResult({
        campaignId: data.campaignId,
        booleanQuery: data.booleanQuery,
        scrapingPlan: data.scrapingPlan,
        topics,
        provider: data.provider,
      });

      if (data.message) {
        setInfoMessage(data.message);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erro inesperado.";
      setErrorMessage(
        message || "Nao foi possivel gerar a string agora. Por favor, tente novamente.",
      );
    } finally {
      clearInterval(progressInterval);
      setTimeout(() => setProgress(0), 500);
      setLoading(false);
    }
  }

  async function handleCopy() {
    if (!result?.booleanQuery) return;

    await navigator.clipboard.writeText(result.booleanQuery);
    setCopied(true);
  }

  async function handleRunScraping() {
    if (!result) return;

    setIsScraping(true);

    try {
      const response = await runDeepScraping({
        campaignId: result.campaignId,
        booleanQuery: result.booleanQuery,
        topics: result.topics,
      });

      setScoutedCandidates(response.candidates);

      if (response.candidates.length === 0) {
        setToast({
          tone: "info",
          message: "Nenhum perfil aderente retornado na busca atual.",
        });
      }
    } catch {
      setToast({
        tone: "error",
        message: "LinkedIn inacessivel no momento. Tente novamente em instantes.",
      });
    } finally {
      setIsScraping(false);
    }
  }

  async function handleAnalyzeCandidate(candidate: ScoutedCandidate) {
    if (!result || candidate.id === undefined) return;

    setAnalyzingId(candidate.id);

    try {
      const analysis = await analyzeScoutedCandidateWithOllama({
        candidateId: candidate.id,
        campaignId: result.campaignId,
        profileSummary: candidateSummary(candidate),
        topics: result.topics,
      });

      setScoutedCandidates((prev) =>
        prev.map((item) =>
          item.id === candidate.id
            ? { ...item, ai_score: analysis.score, ai_reason: analysis.reason }
            : item,
        ),
      );
    } catch {
      setToast({
        tone: "error",
        message: "Falha ao analisar perfil com Ollama. Verifique o servico local.",
      });
    } finally {
      setAnalyzingId(null);
    }
  }

  const isReady = jobTitle.trim() && topicConfig.every((section) => topics[section.key].trim());

  return (
    <AppShell maxWidthClass="max-w-[600px]">
      {toast && <Toast tone={toast.tone} message={toast.message} onClose={() => setToast(null)} />}

      <header className="mb-8 text-center tq-enter">
        <div className="inline-flex items-center gap-2 rounded-full border border-slate-600/60 bg-slate-900/40 px-3 py-1 text-xs text-slate-300">
          <BrainCircuit className="h-3.5 w-3.5" />
          Soft Minimalist Tech
        </div>
        <h1 className="mt-4 text-5xl font-semibold tracking-[-0.025em] text-[#E2E8F0]">TalentQ</h1>
        <p className="mt-3 text-sm text-slate-300 sm:text-base">
          Estruture briefing executivo e gere hunting inteligente com IA local.
        </p>
      </header>

      <form
          onSubmit={handleSubmit}
        className={`tq-enter tq-delay-1 rounded-[16px] border border-slate-500/20 bg-[#1E293B]/90 p-6 shadow-[0_12px_32px_rgba(2,6,23,0.4)] backdrop-blur-md transition-all duration-500 ease-in-out sm:p-7 ${
          shakeForm ? "[animation:tq-shake_0.35s_ease-in-out]" : ""
        }`}
      >
        <div className="space-y-5">
          <div>
            <FieldLabel htmlFor="jobTitle">Titulo da Vaga</FieldLabel>
            <input
              id="jobTitle"
              type="text"
              placeholder="Ex: Tech Lead Python"
              value={jobTitle}
              onChange={(event) => {
                setJobTitle(event.target.value);
                setFieldErrors((prev) => ({ ...prev, jobTitle: false }));
              }}
              className={`w-full rounded-xl border bg-slate-950/75 px-4 py-3 text-sm text-slate-100 outline-none transition-all duration-500 ease-in-out placeholder:text-slate-500 focus:ring-2 focus:ring-[#E2E8F0]/25 ${
                fieldErrors.jobTitle
                  ? "border-rose-400/70 focus:border-rose-400"
                  : "border-slate-700 focus:border-[#E2E8F0]"
              }`}
            />
          </div>

          {topicConfig.map((section) => {
            const Icon = section.icon;

            return (
              <div key={section.key} className="space-y-2">
                <label
                  htmlFor={section.key}
                  className="inline-flex items-center gap-2 text-sm font-medium tracking-[0.01em] text-[#E2E8F0]"
                >
                  <Icon className="h-4 w-4 text-slate-300" />
                  {section.title}
                </label>
                <textarea
                  id={section.key}
                  value={topics[section.key]}
                  onChange={(event) => setTopicValue(section.key, event.target.value)}
                  rows={3}
                  placeholder={section.placeholder}
                  className={`w-full rounded-xl border bg-slate-950/75 px-4 py-3 text-sm text-slate-100 outline-none transition-all duration-500 ease-in-out placeholder:text-slate-500 focus:ring-2 focus:ring-[#E2E8F0]/25 ${
                    fieldErrors[section.key]
                      ? "border-rose-400/70 focus:border-rose-400"
                      : "border-slate-700 focus:border-[#E2E8F0]"
                  }`}
                />
              </div>
            );
          })}

          {loading && (
            <div className="space-y-2">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-slate-300/90 to-slate-100 transition-all duration-500 ease-in-out"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-xs text-slate-300">Processando estrategicamente com IA local...</p>
            </div>
          )}

          <ActionButton
            type="submit"
            disabled={loading}
            className={`w-full px-5 py-3 text-sm font-semibold transition-all duration-500 ease-in-out ${
              isReady
                ? "shadow-[0_0_20px_rgba(226,232,240,0.25),0_8px_30px_rgba(2,6,23,0.45)]"
                : "shadow-[0_8px_30px_rgba(2,6,23,0.45)]"
            }`}
          >
            {loading && (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#E2E8F0]/80 border-t-transparent" />
            )}
            {loading ? "Gerando Hunting Inteligente..." : "Gerar Hunting com IA"}
          </ActionButton>
        </div>
      </form>

      {errorMessage && (
        <Alert tone="error" className="mt-4 tq-enter tq-delay-2 transition-all duration-500 ease-in-out">
          Nao foi possivel gerar a string agora. Por favor, tente novamente.
        </Alert>
      )}

      {infoMessage && (
        <Alert tone="info" className="mt-4 tq-enter tq-delay-2 transition-all duration-500 ease-in-out">
          {infoMessage}
        </Alert>
      )}

      {result && <ResultCard result={result} copied={copied} onCopy={handleCopy} />}

      {result && (
        <Panel className="mt-6 rounded-[16px] border border-slate-600/40 bg-[#1E293B]/85 p-4 tq-enter tq-delay-2 transition-all duration-500 ease-in-out sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.08em] text-slate-300">Deep Scraping</p>
              <p className="mt-1 text-sm text-slate-200">
                Extraia candidatos do LinkedIn e aplique ranking com IA local.
              </p>
            </div>

            <ActionButton
              onClick={handleRunScraping}
              disabled={isScraping}
              className="px-4 py-2 text-sm font-semibold"
            >
              {isScraping ? (
                <>
                  <CircleDashed className="h-4 w-4 animate-spin" />
                  Buscando perfis...
                </>
              ) : (
                "Executar Deep Scraping"
              )}
            </ActionButton>
          </div>
        </Panel>
      )}

      {hasCandidates && (
        <section className="mt-6 tq-enter tq-delay-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[#E2E8F0]">Perfis Encontrados</h2>
            <span className="text-xs text-slate-300">{orderedCandidates.length} candidatos</span>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {orderedCandidates.map((candidate, index) => (
              <CandidateCard
                key={candidate.linkedin_profile_url}
                candidate={candidate}
                index={index}
                loading={analyzingId === candidate.id}
                onAnalyze={() => handleAnalyzeCandidate(candidate)}
              />
            ))}
          </div>
        </section>
      )}
    </AppShell>
  );
}

function FieldLabel({ htmlFor, children }: { htmlFor: string; children: string }) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-2 block text-sm font-medium tracking-[0.01em] text-[#E2E8F0]"
    >
      {children}
    </label>
  );
}
