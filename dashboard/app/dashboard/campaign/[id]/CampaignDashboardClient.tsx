"use client";

import AppShell from "@/components/ui/AppShell";
import { ActionButton, LinkButton } from "@/components/ui/Button";
import Panel from "@/components/ui/Panel";
import { parseCandidateAnswers, parseTopicsFromRaw, type StrategicTopics } from "@/lib/hunting";
import {
  BriefcaseBusiness,
  Gem,
  Handshake,
  Rocket,
  Sparkles,
  Wrench,
} from "lucide-react";
import { Fragment, type ComponentType, useMemo, useState } from "react";

type Campaign = {
  id: number | string;
  job_title: string;
  boolean_query: string;
  requirements_raw: string;
};

type CandidateResponse = {
  id: number | string;
  full_name: string;
  email: string;
  answers: string;
  ai_score: number | null;
  ai_justification?: string | null;
};

type CampaignDashboardClientProps = {
  campaign: Campaign;
  candidates: CandidateResponse[];
};

type TopicItem = {
  key: keyof StrategicTopics;
  label: string;
  icon: ComponentType<{ className?: string }>;
};

const topicItems: TopicItem[] = [
  { key: "hardSkillsStack", label: "Hard Skills & Stack", icon: Wrench },
  { key: "seniorityContext", label: "Senioridade & Contexto", icon: BriefcaseBusiness },
  { key: "keyDeliverablesKpis", label: "Principais Entregas (KPIs)", icon: Rocket },
  { key: "cultureSoftSkills", label: "Cultura & Soft Skills", icon: Handshake },
  { key: "niceToHave", label: "Diferenciais (Nice to have)", icon: Gem },
];

function scoreBadgeClasses(score: number | null) {
  if (score === null) {
    return "border-slate-500/50 bg-slate-700/40 text-slate-200";
  }

  if (score >= 80) {
    return "border-emerald-400/40 bg-emerald-500/20 text-emerald-200";
  }

  if (score >= 50) {
    return "border-amber-400/40 bg-amber-500/20 text-amber-200";
  }

  return "border-rose-400/40 bg-rose-500/20 text-rose-200";
}

export default function CampaignDashboardClient({ campaign, candidates }: CampaignDashboardClientProps) {
  const [expandedId, setExpandedId] = useState<number | string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState("");
  const campaignTopics = useMemo(() => parseTopicsFromRaw(campaign.requirements_raw), [campaign.requirements_raw]);

  async function handleCopyBoolean() {
    await navigator.clipboard.writeText(campaign.boolean_query);
    setCopyFeedback("String booleana copiada.");
    setTimeout(() => setCopyFeedback(""), 1800);
  }

  async function handleCopyScreeningLink() {
    const link = `${window.location.origin}/candidate/${campaign.id}`;
    await navigator.clipboard.writeText(link);
    setCopyFeedback("Link da triagem copiado.");
    setTimeout(() => setCopyFeedback(""), 1800);
  }

  return (
    <AppShell maxWidthClass="max-w-[980px]">
      <header className="tq-enter flex flex-col gap-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E2E8F0]">TalentQ Dashboard</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-0.02em] text-[#E2E8F0] sm:text-4xl">
            {campaign.job_title}
          </h1>
        </div>

        <Panel className="rounded-[16px] bg-[#1E293B]/85 p-4 transition-all duration-500 ease-in-out">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.08em] text-slate-300">
            <Sparkles className="h-4 w-4" />
            Hunting Output
          </div>
          <p className="mt-2 break-words rounded-lg bg-slate-900 p-3 text-sm text-slate-100">
            {campaign.boolean_query}
          </p>
          <ActionButton
            onClick={handleCopyBoolean}
            className="mt-3 px-3 py-2 text-xs transition-all duration-500 ease-in-out"
          >
            Copiar String
          </ActionButton>
        </Panel>

        <Panel className="rounded-[16px] bg-[#1E293B]/85 p-4 transition-all duration-500 ease-in-out">
          <p className="text-xs uppercase tracking-[0.08em] text-slate-300">Topicos Estrategicos da Vaga</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {topicItems.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.key} className="rounded-lg border border-slate-700 bg-slate-950/70 p-3">
                  <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#E2E8F0]">
                    <Icon className="h-4 w-4 text-slate-300" />
                    {item.label}
                  </p>
                  <p className="mt-2 text-sm text-slate-200">{campaignTopics[item.key] || "Nao informado"}</p>
                </div>
              );
            })}
          </div>
        </Panel>

        <div className="flex flex-wrap items-center gap-3">
          <LinkButton href="/" className="px-4 py-2 text-sm transition-all duration-500 ease-in-out">
            Voltar para o Inicio
          </LinkButton>

          <ActionButton
            onClick={handleCopyScreeningLink}
            className="px-4 py-2 text-sm transition-all duration-500 ease-in-out"
          >
            Link da Triagem
          </ActionButton>

          {copyFeedback && <span className="text-xs text-[#E2E8F0]">{copyFeedback}</span>}
        </div>
      </header>

      <Panel className="mt-8 tq-enter tq-delay-1 rounded-[16px] bg-[#1E293B]/85 p-4 transition-all duration-500 ease-in-out sm:p-5">
        <h2 className="text-lg font-semibold tracking-[-0.01em] text-slate-100">Candidatos (ordenados por score)</h2>

          <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-800">
            <table className="min-w-full divide-y divide-slate-800 text-sm">
              <thead className="bg-slate-900/90 text-slate-300">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Candidato</th>
                  <th className="px-4 py-3 text-left font-medium">E-mail</th>
                  <th className="px-4 py-3 text-left font-medium">Score IA</th>
                  <th className="px-4 py-3 text-left font-medium">Acoes</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-800 bg-slate-900/40">
                {candidates.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                      Ainda nao existem respostas para esta campanha.
                    </td>
                  </tr>
                )}

                {candidates.map((candidate) => {
                  const isExpanded = expandedId === candidate.id;
                  const formattedScore = candidate.ai_score === null ? "--" : `${candidate.ai_score}`;
                  const parsedAnswers = parseCandidateAnswers(candidate.answers);

                  return (
                    <Fragment key={candidate.id}>
                      <tr className="transition-all duration-500 ease-in-out hover:bg-slate-800/30">
                        <td className="px-4 py-3 font-medium text-slate-100">{candidate.full_name}</td>
                        <td className="px-4 py-3 text-slate-300">{candidate.email}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${scoreBadgeClasses(candidate.ai_score)}`}
                          >
                            {formattedScore}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <ActionButton
                            onClick={() => setExpandedId(isExpanded ? null : candidate.id)}
                            className="px-3 py-2 text-xs transition-all duration-500 ease-in-out"
                          >
                            {isExpanded ? "Ocultar Resposta" : "Ver Resposta Completa"}
                          </ActionButton>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr>
                          <td colSpan={4} className="bg-slate-950/60 px-4 py-4">
                            <div className="space-y-4">
                              <div>
                                <p className="text-xs uppercase tracking-[0.08em] text-slate-400">Resposta Estruturada do Candidato</p>
                                {parsedAnswers ? (
                                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                                    {topicItems.map((item) => {
                                      const Icon = item.icon;
                                      return (
                                        <div
                                          key={item.key}
                                          className="rounded-lg border border-slate-800 bg-slate-950/80 p-3"
                                        >
                                          <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#E2E8F0]">
                                            <Icon className="h-3.5 w-3.5 text-slate-300" />
                                            {item.label}
                                          </p>
                                          <p className="mt-2 text-sm text-slate-100">
                                            {parsedAnswers[item.key] || "Nao informado"}
                                          </p>
                                        </div>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <p className="mt-2 whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-sm text-slate-100">
                                    {candidate.answers}
                                  </p>
                                )}
                              </div>

                              <div>
                                <p className="text-xs uppercase tracking-[0.08em] text-slate-400">Justificativa da IA</p>
                                <p className="mt-2 whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-sm text-slate-100">
                                  {candidate.ai_justification?.trim() ||
                                    "Justificativa nao disponivel para esta candidatura."}
                                </p>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
      </Panel>
    </AppShell>
  );
}
