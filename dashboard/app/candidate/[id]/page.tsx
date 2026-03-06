import { createClient } from "@supabase/supabase-js";
import { notFound } from "next/navigation";
import CandidateForm, { type CandidateActionState } from "./CandidateForm";
import { scoreCandidateAnswer } from "@/lib/ai";
import AppShell from "@/components/ui/AppShell";
import {
  combineCandidateTopicAnswers,
  parseTopicsFromRaw,
  type StrategicTopics,
} from "@/lib/hunting";

type Campaign = {
  id: number | string;
  job_title: string;
  requirements_raw: string;
};

type PageProps = {
  params: Promise<{ id: string }>;
};

function getSupabaseCredentials() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error("Variaveis de ambiente do Supabase nao configuradas.");
  }

  return { url, key };
}

async function fetchCampaignById(id: string): Promise<Campaign | null> {
  const { url, key } = getSupabaseCredentials();
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase
    .from("campaigns")
    .select("id, job_title, requirements_raw")
    .eq("id", id)
    .single();

  if (error) {
    return null;
  }

  return data as Campaign;
}

export default async function CandidatePage({ params }: PageProps) {
  const { id } = await params;
  const campaign = await fetchCampaignById(id);

  if (!campaign) {
    notFound();
  }

  const resolvedCampaign = campaign;

  async function submitCandidate(
    _prevState: CandidateActionState,
    formData: FormData,
  ): Promise<CandidateActionState> {
    "use server";

    try {
      const fullName = String(formData.get("fullName") ?? "").trim();
      const email = String(formData.get("email") ?? "").trim();

      const topicAnswers: StrategicTopics = {
        hardSkillsStack: String(formData.get("hardSkillsStack") ?? "").trim(),
        seniorityContext: String(formData.get("seniorityContext") ?? "").trim(),
        keyDeliverablesKpis: String(formData.get("keyDeliverablesKpis") ?? "").trim(),
        cultureSoftSkills: String(formData.get("cultureSoftSkills") ?? "").trim(),
        niceToHave: String(formData.get("niceToHave") ?? "").trim(),
      };

      if (!fullName || !email || Object.values(topicAnswers).some((value) => !value)) {
        return {
          success: false,
          message: "",
          error: "Preencha todos os campos obrigatorios.",
        };
      }

      const combinedAnswersText = combineCandidateTopicAnswers(topicAnswers);
      const parsedEvaluation = await scoreCandidateAnswer(
        resolvedCampaign.requirements_raw,
        combinedAnswersText,
      );

      const { url, key } = getSupabaseCredentials();
      const supabase = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const payloadWithJustification = {
        campaign_id: resolvedCampaign.id,
        full_name: fullName,
        email,
        answers: JSON.stringify(topicAnswers),
        ai_score: parsedEvaluation.score,
        ai_justification: parsedEvaluation.justification,
      };

      let { error } = await supabase.from("candidates_responses").insert(payloadWithJustification);

      // Backward compatibility in case the table does not have ai_justification yet.
      if (error?.message?.toLowerCase().includes("ai_justification")) {
        ({ error } = await supabase.from("candidates_responses").insert({
          campaign_id: resolvedCampaign.id,
          full_name: fullName,
          email,
          answers: JSON.stringify(topicAnswers),
          ai_score: parsedEvaluation.score,
        }));
      }

      if (error) {
        return {
          success: false,
          message: "",
          error: `Falha ao salvar candidatura: ${error.message}`,
        };
      }

      return {
        success: true,
        message: `Obrigado! Sua candidatura foi enviada e esta sendo processada por nossa IA. (${parsedEvaluation.provider})`,
      };
    } catch {
      return {
        success: false,
        message: "",
        error: "Erro inesperado ao processar candidatura.",
      };
    }
  }

  return (
    <AppShell maxWidthClass="max-w-[600px]">
      <header className="tq-enter">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E2E8F0]">TalentQ Candidate</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#E2E8F0] sm:text-4xl">
            {resolvedCampaign.job_title}
          </h1>
          <p className="mt-4 text-sm text-slate-300 sm:text-base">
            Responda as perguntas abaixo para se candidatar.
          </p>
      </header>

      <CandidateForm action={submitCandidate} campaignTopics={parseTopicsFromRaw(resolvedCampaign.requirements_raw)} />
    </AppShell>
  );
}
