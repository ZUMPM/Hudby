import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { Github, Cloud, Server, Check, ArrowRight, Sparkles, Zap } from "lucide-react";

export default function CodeOnboarding({ connections }) {
  const githubConnected = !!connections?.github;
  const hostingConnected = !!connections?.netlify || !!connections?.aws;

  const steps = [
    {
      id: "github",
      label: "Connect GitHub",
      description: "Echo AI creates a repository in your GitHub account to store your project's code.",
      icon: Github,
      done: githubConnected,
      link: "/connectors",
      linkLabel: "Connect GitHub",
    },
    {
      id: "hosting",
      label: "Connect a hosting provider",
      description: "Connect Netlify or AWS Amplify so Echo AI can deploy your app to a live URL automatically.",
      icon: Cloud,
      done: hostingConnected,
      link: "/connectors",
      linkLabel: "Connect hosting",
    },
  ];

  const allDone = githubConnected && hostingConnected;

  if (allDone) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="max-w-lg text-center"
        >
          <motion.div
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-3xl"
            style={{
              background: "linear-gradient(135deg, rgba(139,92,246,0.18), rgba(109,40,217,0.08))",
              boxShadow: "0 0 40px rgba(139,92,246,0.15)",
            }}
          >
            <Sparkles size={36} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
          </motion.div>
          <h2 className="hudby-text-bright text-[24px] font-semibold tracking-tight">Ready to build</h2>
          <p className="hudby-muted mt-3 text-[14px] leading-relaxed">
            Your services are connected. Describe what you want to build in the chat panel and Echo AI will
            create a GitHub repository, generate your application, and deploy it live.
          </p>
          <div className="mt-8 flex items-center justify-center gap-3">
            <div className="flex items-center gap-2 rounded-lg px-3 py-2 text-[12px] font-medium"
              style={{ background: "rgba(var(--hudby-success-rgb),0.08)", color: "rgb(var(--hudby-success-rgb))" }}>
              <Check size={14} /> GitHub
            </div>
            <div className="flex items-center gap-2 rounded-lg px-3 py-2 text-[12px] font-medium"
              style={{ background: "rgba(var(--hudby-success-rgb),0.08)", color: "rgb(var(--hudby-success-rgb))" }}>
              <Check size={14} /> {connections?.netlify ? "Netlify" : "AWS Amplify"}
            </div>
          </div>
          <div className="hudby-border mt-8 flex items-center justify-center gap-6 border-t pt-6">
            <div className="flex items-center gap-2 text-[12px] hudby-muted">
              <Github size={14} /> GitHub repo
            </div>
            <div className="flex items-center gap-2 text-[12px] hudby-muted">
              <Zap size={14} /> Auto-deploy
            </div>
            <div className="flex items-center gap-2 text-[12px] hudby-muted">
              <Cloud size={14} /> Live URL
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  const currentStep = !githubConnected ? 0 : 1;

  return (
    <div className="flex h-full flex-col items-center justify-center px-8">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md"
      >
        <div className="mb-6 text-center">
          <h2 className="hudby-text-bright text-[22px] font-semibold tracking-tight">Complete setup to start building</h2>
          <p className="hudby-muted mt-2 text-[13.5px] leading-relaxed">
            Connect these services so Echo AI can create repositories and deploy your apps.
          </p>
        </div>

        <div className="space-y-3">
          {steps.map((step, i) => {
            const Icon = step.icon;
            const isCurrent = i === currentStep && !step.done;
            return (
              <motion.div
                key={step.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.1 + i * 0.08 }}
                className={`relative overflow-hidden rounded-2xl border p-4 transition-all ${
                  step.done ? "hudby-surface" : isCurrent ? "hudby-surface-2" : "hudby-surface"
                }`}
                style={{
                  borderColor: step.done
                    ? "rgba(var(--hudby-success-rgb),0.25)"
                    : isCurrent
                    ? "rgba(var(--hudby-accent-rgb),0.3)"
                    : "rgba(var(--hudby-border-rgb),0.5)",
                }}
              >
                {isCurrent && (
                  <motion.div
                    initial={{ x: "-100%" }}
                    animate={{ x: "100%" }}
                    transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                    className="absolute inset-0 opacity-30"
                    style={{
                      background: "linear-gradient(90deg, transparent, rgba(139,92,246,0.08), transparent)",
                    }}
                  />
                )}
                <div className="relative flex items-start gap-3">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={
                      step.done
                        ? { background: "rgba(var(--hudby-success-rgb),0.12)" }
                        : isCurrent
                        ? { background: "rgba(var(--hudby-accent-rgb),0.12)" }
                        : { background: "rgba(var(--hudby-border-rgb),0.3)" }
                    }
                  >
                    {step.done ? (
                      <Check size={18} style={{ color: "rgb(var(--hudby-success-rgb))" }} />
                    ) : (
                      <Icon size={18} style={{ color: isCurrent ? "rgb(var(--hudby-accent-rgb))" : "rgb(var(--hudby-muted-rgb))" }} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="hudby-muted text-[10.5px] font-semibold uppercase tracking-wider">
                        Step {i + 1}
                      </span>
                      {step.done && (
                        <span className="text-[10px] font-semibold" style={{ color: "rgb(var(--hudby-success-rgb))" }}>
                          CONNECTED
                        </span>
                      )}
                    </div>
                    <h3 className={`mt-0.5 text-[14px] font-semibold ${step.done ? "hudby-text" : "hudby-text-bright"}`}>
                      {step.label}
                    </h3>
                    <p className="hudby-muted mt-1 text-[12px] leading-relaxed">{step.description}</p>
                    {!step.done && (
                      <Link
                        to={step.link}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
                        style={{
                          background: isCurrent
                            ? "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))"
                            : "rgba(var(--hudby-border-rgb),0.4)",
                          color: isCurrent ? "white" : "rgb(var(--hudby-text-rgb))",
                        }}
                      >
                        {step.linkLabel} <ArrowRight size={12} />
                      </Link>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        <p className="hudby-muted mt-5 text-center text-[11.5px] leading-relaxed">
          Tip: You can also connect AWS Amplify, Supabase, Stripe, and more from the Connectors page.
        </p>
      </motion.div>
    </div>
  );
}