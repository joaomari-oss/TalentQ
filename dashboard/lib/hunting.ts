export type StrategicTopics = {
  hardSkillsStack: string;
  seniorityContext: string;
  keyDeliverablesKpis: string;
  cultureSoftSkills: string;
  niceToHave: string;
};

export function formatStrategicTopics(topics: StrategicTopics): string {
  return [
    `Hard Skills & Stack: ${topics.hardSkillsStack}`,
    `Senioridade & Contexto: ${topics.seniorityContext}`,
    `Principais Entregas (KPIs): ${topics.keyDeliverablesKpis}`,
    `Cultura & Soft Skills: ${topics.cultureSoftSkills}`,
    `Diferenciais (Nice to have): ${topics.niceToHave}`,
  ].join("\n\n");
}

export function combineCandidateTopicAnswers(answers: StrategicTopics): string {
  return [
    `Experiencia em Hard Skills & Stack: ${answers.hardSkillsStack}`,
    `Senioridade & Contexto: ${answers.seniorityContext}`,
    `Experiencias com Entregas e KPIs: ${answers.keyDeliverablesKpis}`,
    `Cultura & Soft Skills: ${answers.cultureSoftSkills}`,
    `Diferenciais: ${answers.niceToHave}`,
  ].join("\n\n");
}

export function parseTopicsFromRaw(raw: string): StrategicTopics {
  const defaults: StrategicTopics = {
    hardSkillsStack: "",
    seniorityContext: "",
    keyDeliverablesKpis: "",
    cultureSoftSkills: "",
    niceToHave: "",
  };

  const sections = raw.split(/\n\n+/);
  for (const section of sections) {
    const normalized = section.trim();
    if (!normalized) continue;

    if (normalized.toLowerCase().startsWith("hard skills & stack:")) {
      defaults.hardSkillsStack = normalized.replace(/hard skills & stack:\s*/i, "").trim();
      continue;
    }

    if (normalized.toLowerCase().startsWith("senioridade & contexto:")) {
      defaults.seniorityContext = normalized.replace(/senioridade & contexto:\s*/i, "").trim();
      continue;
    }

    if (normalized.toLowerCase().startsWith("principais entregas (kpis):")) {
      defaults.keyDeliverablesKpis = normalized
        .replace(/principais entregas \(kpis\):\s*/i, "")
        .trim();
      continue;
    }

    if (normalized.toLowerCase().startsWith("cultura & soft skills:")) {
      defaults.cultureSoftSkills = normalized.replace(/cultura & soft skills:\s*/i, "").trim();
      continue;
    }

    if (normalized.toLowerCase().startsWith("diferenciais (nice to have):")) {
      defaults.niceToHave = normalized.replace(/diferenciais \(nice to have\):\s*/i, "").trim();
      continue;
    }
  }

  return defaults;
}

export function parseCandidateAnswers(raw: string): StrategicTopics | null {
  try {
    const parsed = JSON.parse(raw) as Partial<StrategicTopics>;

    if (
      typeof parsed.hardSkillsStack === "string" ||
      typeof parsed.seniorityContext === "string" ||
      typeof parsed.keyDeliverablesKpis === "string" ||
      typeof parsed.cultureSoftSkills === "string" ||
      typeof parsed.niceToHave === "string"
    ) {
      return {
        hardSkillsStack: parsed.hardSkillsStack ?? "",
        seniorityContext: parsed.seniorityContext ?? "",
        keyDeliverablesKpis: parsed.keyDeliverablesKpis ?? "",
        cultureSoftSkills: parsed.cultureSoftSkills ?? "",
        niceToHave: parsed.niceToHave ?? "",
      };
    }

    return null;
  } catch {
    return null;
  }
}
