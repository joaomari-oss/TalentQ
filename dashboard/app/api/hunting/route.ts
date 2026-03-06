import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { generateBooleanQuery } from "@/lib/ai";
import { type StrategicTopics } from "@/lib/hunting";

type HuntingPayload = {
  jobTitle?: string;
  topics?: Partial<StrategicTopics>;
};

export async function POST(request: Request) {
  try {
    const { jobTitle, topics }: HuntingPayload = await request.json();

    const resolvedTopics: StrategicTopics = {
      hardSkillsStack: topics?.hardSkillsStack?.trim() ?? "",
      seniorityContext: topics?.seniorityContext?.trim() ?? "",
      keyDeliverablesKpis: topics?.keyDeliverablesKpis?.trim() ?? "",
      cultureSoftSkills: topics?.cultureSoftSkills?.trim() ?? "",
      niceToHave: topics?.niceToHave?.trim() ?? "",
    };

    const hasEmptyTopic = Object.values(resolvedTopics).some((value) => !value);

    if (!jobTitle?.trim() || hasEmptyTopic) {
      return NextResponse.json(
        { error: "Campos obrigatorios: jobTitle e todos os 5 topicos estrategicos." },
        { status: 400 },
      );
    }

    const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json(
        { error: "Variaveis de ambiente obrigatorias nao configuradas." },
        { status: 500 },
      );
    }
    const aiResult = await generateBooleanQuery(jobTitle.trim(), resolvedTopics);

    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await supabase
      .from("campaigns")
      .insert({
        job_title: jobTitle.trim(),
        requirements_raw: aiResult.requirementsRaw,
        boolean_query: aiResult.booleanQuery,
      })
      .select("id")
      .single();

    if (error) {
      return NextResponse.json(
        { error: `Falha ao salvar no Supabase: ${error.message}` },
        { status: 500 },
      );
    }

    return NextResponse.json({
      message: aiResult.message,
      provider: aiResult.provider,
      campaignId: data.id,
      booleanQuery: aiResult.booleanQuery,
      scrapingPlan: aiResult.scrapingPlan,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
