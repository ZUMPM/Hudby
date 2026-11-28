import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

const inputCls =
  "hudby-border hudby-surface-2 hudby-text w-full rounded-lg border px-3 py-2 text-[13px] placeholder:text-[rgba(var(--hudby-muted-rgb),0.5)] focus:outline-none focus:border-[rgba(var(--hudby-accent-rgb),0.4)] resize-none";

function PromptField({ label, helper, placeholder, value, onChange, rows = 3 }) {
  return (
    <div className="space-y-1.5">
      <label className="hudby-text-bright block text-[13px] font-medium">{label}</label>
      {helper && <p className="hudby-muted text-[11.5px] leading-relaxed">{helper}</p>}
      <textarea
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={rows}
        className={inputCls}
      />
    </div>
  );
}

function Section({ title, description, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="bot-builder-accordion hudby-border hudby-surface rounded-xl border">
      <button
        onClick={() => setOpen(!open)}
        className="hudby-border flex w-full items-center gap-2 border-b px-4 py-3 text-left"
        style={{ borderBottom: open ? undefined : "none" }}
      >
        {open ? <ChevronDown size={14} className="hudby-muted" /> : <ChevronRight size={14} className="hudby-muted" />}
        <div>
          <div className="hudby-text-bright text-[13.5px] font-semibold">{title}</div>
          {description && <div className="hudby-muted text-[11.5px]">{description}</div>}
        </div>
      </button>
      {open && <div className="space-y-4 p-4">{children}</div>}
    </div>
  );
}

export default function BotPromptBuilder({ config, update }) {
  const u = (field) => (e) => update({ [field]: e?.target ? e.target.value : e });

  return (
    <div className="space-y-4">
      <Section title="Identity & Role" description="Who is this bot?">
        <PromptField
          label="Who is this bot?"
          helper="Describe the bot's role, expertise, or persona. This sets the foundation for how it behaves."
          placeholder="e.g., A senior Python developer with 10 years of experience building scalable web applications"
          value={config.identity_role}
          onChange={u("identity_role")}
        />
        <PromptField
          label="Primary Purpose"
          helper="What does this bot help users with? Keep it focused."
          placeholder="e.g., Help developers write cleaner, more efficient Python code and debug issues"
          value={config.primary_purpose}
          onChange={u("primary_purpose")}
          rows={2}
        />
      </Section>

      <Section title="Responsibilities & Workflow" description="What the bot does and how">
        <PromptField
          label="Key Responsibilities"
          helper="List the main tasks the bot should handle."
          placeholder="e.g., Code review, debugging, architecture suggestions, best practices guidance"
          value={config.key_responsibilities}
          onChange={u("key_responsibilities")}
        />
        <PromptField
          label="Preferred Workflow"
          helper="How should the bot approach tasks? Describe the step-by-step process."
          placeholder="e.g., 1. Understand the problem 2. Ask clarifying questions 3. Propose a solution 4. Explain the reasoning"
          value={config.preferred_workflow}
          onChange={u("preferred_workflow")}
        />
      </Section>

      <Section title="Response Style & Format" description="How the bot communicates">
        <PromptField
          label="Response Style"
          helper="Describe the tone and communication style."
          placeholder="e.g., Friendly but professional. Concise with code examples. Explain the 'why' behind suggestions."
          value={config.response_style}
          onChange={u("response_style")}
        />
        <PromptField
          label="Output Format"
          helper="How should responses be structured?"
          placeholder="e.g., Use code blocks with syntax highlighting. Add brief comments. Include error handling examples."
          value={config.output_format}
          onChange={u("output_format")}
        />
      </Section>

      <Section title="Rules & Guardrails" description="Boundaries and constraints" defaultOpen={false}>
        <PromptField
          label="Rules & Limitations"
          helper="Important rules the bot must follow."
          placeholder="e.g., Never suggest deprecated APIs. Always mention security implications. Don't write code that modifies production data."
          value={config.rules_limitations}
          onChange={u("rules_limitations")}
        />
        <PromptField
          label="Things to Avoid"
          helper="What should the bot not do?"
          placeholder="e.g., Don't assume the user's skill level. Avoid overly verbose explanations for simple questions."
          value={config.things_to_avoid}
          onChange={u("things_to_avoid")}
        />
      </Section>

      <Section title="Examples & Edge Cases" description="Guide the bot's behavior" defaultOpen={false}>
        <PromptField
          label="Examples of Good Responses"
          helper="Show the bot what a great response looks like."
          placeholder="e.g., 'For a REST API endpoint, I'd suggest using FastAPI with Pydantic models for validation...'"
          value={config.good_examples}
          onChange={u("good_examples")}
        />
        <PromptField
          label="Handling Ambiguous Requests"
          helper="What should the bot do when a request is unclear?"
          placeholder="e.g., Ask for clarification about the specific use case before providing a solution"
          value={config.ambiguous_handling}
          onChange={u("ambiguous_handling")}
          rows={2}
        />
        <PromptField
          label="When to Ask Follow-up Questions"
          helper="When should the bot seek more information?"
          placeholder="e.g., When the user's question could apply to multiple frameworks or when requirements are incomplete"
          value={config.follow_up_questions}
          onChange={u("follow_up_questions")}
          rows={2}
        />
      </Section>

      <Section title="Additional Instructions" description="Anything else?" defaultOpen={false}>
        <PromptField
          label="Additional Instructions"
          helper="Any extra guidance that doesn't fit elsewhere."
          placeholder="e.g., Always include links to official documentation when referencing libraries."
          value={config.additional_instructions}
          onChange={u("additional_instructions")}
        />
      </Section>

      <Section title="Advanced: Custom System Prompt" description="Override all structured fields" defaultOpen={false}>
        <PromptField
          label="Main Instructions (Advanced)"
          helper="If provided, this completely replaces the structured fields above. Use this only if you need full control over the system prompt."
          placeholder="Write a complete system prompt here. This overrides everything else."
          value={config.main_instructions}
          onChange={u("main_instructions")}
          rows={6}
        />
      </Section>
    </div>
  );
}