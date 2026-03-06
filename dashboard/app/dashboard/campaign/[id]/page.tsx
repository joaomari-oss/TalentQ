import { createClient } from "@supabase/supabase-js";
import { notFound } from "next/navigation";
import CampaignDashboardClient from "./CampaignDashboardClient";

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

function parseCampaignId(value: string): number | string {
  const asNumber = Number(value);
  return Number.isFinite(asNumber) ? asNumber : value;
}

async function fetchCampaignAndCandidates(id: string): Promise<{
  campaign: Campaign | null;
  candidates: CandidateResponse[];
}> {
  const { url, key } = getSupabaseCredentials();
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const parsedId = parseCampaignId(id);

  const [{ data: campaignData, error: campaignError }, { data: candidatesData, error: candidatesError }] =
    await Promise.all([
      supabase
        .from("campaigns")
        .select("id, job_title, boolean_query, requirements_raw")
        .eq("id", parsedId)
        .single(),
      
      supabase
        .from("candidates_responses")
        .select("id, full_name, email, answers, ai_score, ai_justification")
        .eq("campaign_id", parsedId)
        .order("ai_score", { ascending: false }),
    ]);

  if (campaignError || !campaignData) {
    return { campaign: null, candidates: [] };
  }

  return {
    campaign: campaignData as Campaign,
    candidates: candidatesError ? [] : ((candidatesData ?? []) as CandidateResponse[]),
  };
}

export default async function CampaignManagementPage({ params }: PageProps) {
  const { id } = await params;
  const { campaign, candidates } = await fetchCampaignAndCandidates(id);

  if (!campaign) {
    notFound();
  }

  return <CampaignDashboardClient campaign={campaign} candidates={candidates} />;
}
