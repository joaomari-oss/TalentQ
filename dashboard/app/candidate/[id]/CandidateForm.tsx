"use client";

import Alert from "@/components/ui/Alert";
import { ActionButton } from "@/components/ui/Button";
import Panel from "@/components/ui/Panel";
import { BriefcaseBusiness, Gem, Handshake, Rocket, Wrench } from "lucide-react";
import { type ComponentType } from "react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { type StrategicTopics } from "@/lib/hunting";

export type CandidateActionState = {
  success: boolean;
  message: string;
  error?: string;
};

type CandidateFormProps = {
  action: (state: CandidateActionState, formData: FormData) => Promise<CandidateActionState>;
  campaignTopics: StrategicTopics;
};

const initialState: CandidateActionState = {
  success: false,
  message: "",
};

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <ActionButton
      type="submit"
      disabled={pending}
      className="w-full px-5 py-3 text-sm font-semibold shadow-[0_8px_30px_rgba(2,6,23,0.45)]"
    >
      {pending && (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#E2E8F0]/80 border-t-transparent" />
      )}
      {pending ? "Enviando..." : "Enviar Candidatura"}
    </ActionButton>
  );
}

export default function CandidateForm({ action, campaignTopics }: CandidateFormProps) {
  const [state, formAction] = useActionState(action, initialState);

  if (state.success) {
    return (
      <Alert tone="success" className="mt-8 tq-enter tq-delay-2">
        {state.message}
      </Alert>
    );
  }

  return (
    <form action={formAction} className="mt-8 tq-enter tq-delay-1">
      <Panel className="space-y-5 rounded-[16px] bg-[#1E293B]/85 transition-all duration-500 ease-in-out">
        <div>
        <label htmlFor="fullName" className="mb-2 block text-sm font-medium text-[#E2E8F0]">
          Nome Completo
        </label>
        <input
          id="fullName"
          name="fullName"
          type="text"
          required
          className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-3 text-sm text-slate-100 outline-none transition-all duration-500 ease-in-out placeholder:text-slate-500 focus:border-[#E2E8F0] focus:ring-2 focus:ring-[#E2E8F0]/20"
          placeholder="Seu nome"
        />
        </div>

        <div>
        <label htmlFor="email" className="mb-2 block text-sm font-medium text-[#E2E8F0]">
          E-mail
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-3 text-sm text-slate-100 outline-none transition-all duration-500 ease-in-out placeholder:text-slate-500 focus:border-[#E2E8F0] focus:ring-2 focus:ring-[#E2E8F0]/20"
          placeholder="voce@email.com"
        />
        </div>

        <TopicField
          id="hardSkillsStack"
          label="Sua experiencia com Hard Skills & Stack"
          hint={campaignTopics.hardSkillsStack}
          icon={Wrench}
        />

        <TopicField
          id="seniorityContext"
          label="Senioridade & Contexto"
          hint={campaignTopics.seniorityContext}
          icon={BriefcaseBusiness}
        />

        <TopicField
          id="keyDeliverablesKpis"
          label="Entregas e KPIs em 90 dias"
          hint={campaignTopics.keyDeliverablesKpis}
          icon={Rocket}
        />

        <TopicField
          id="cultureSoftSkills"
          label="Cultura e Soft Skills"
          hint={campaignTopics.cultureSoftSkills}
          icon={Handshake}
        />

        <TopicField
          id="niceToHave"
          label="Diferenciais que voce possui"
          hint={campaignTopics.niceToHave}
          icon={Gem}
        />

        {state.error && <Alert tone="error">{state.error}</Alert>}

        <SubmitButton />
      </Panel>
    </form>
  );
}

function TopicField({
  id,
  label,
  hint,
  icon: Icon,
}: {
  id: keyof StrategicTopics;
  label: string;
  hint: string;
  icon: ComponentType<{ className?: string }>;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 inline-flex items-center gap-2 text-sm font-medium text-[#E2E8F0]">
        <Icon className="h-4 w-4 text-slate-300" />
        {label}
      </label>
      <p className="mb-2 text-xs text-slate-400">Referencia da vaga: {hint || "Nao informado"}</p>
      <textarea
        id={id}
        name={id}
        required
        rows={3}
        className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-3 text-sm text-slate-100 outline-none transition-all duration-500 ease-in-out placeholder:text-slate-500 focus:border-[#E2E8F0] focus:ring-2 focus:ring-[#E2E8F0]/20"
        placeholder="Descreva evidencias concretas da sua experiencia nesse topico..."
      />
    </div>
  );
}
