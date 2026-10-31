import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight, Bot, Braces, Check, ChevronRight, Code2, Command, Globe2,
  KeyRound, Link2, MessageSquare, Plug, Radio, Sparkles, Workflow, Zap
} from "lucide-react";
import HudbyLogo from "@/components/hudby/HudbyLogo";
import GhostFibers from "@/components/effects/GhostFibers";

const FEATURES = [
  { id: "chat", label: "AI chat", eyebrow: "THINK FASTER", title: "One workspace. More ways to get things done.", body: "Stop jumping between tools and disconnected AI tabs. Chat, reason, create and get answers in one focused workspace.", icon: MessageSquare },
  { id: "connectors", label: "Connectors", eyebrow: "BRING YOUR TOOLS", title: "Your tools should work together.", body: "Connect the services you already use and bring the context you need into one place. Less switching. More momentum.", icon: Plug },
  { id: "bots", label: "Bots", eyebrow: "MAKE IT REPEATABLE", title: "Turn good workflows into capable bots.", body: "Create purpose-built assistants for the work you repeat, with the tools and knowledge they need to help.", icon: Bot },
  { id: "sources", label: "Links & sources", eyebrow: "KEEP CONTEXT CLOSE", title: "Give every answer its context.", body: "Keep useful links and sources organized, ready to reference when you need better-informed work.", icon: Link2 },
  { id: "code", label: "Code", eyebrow: "BUILD WITH LESS FRICTION", title: "Go from idea to working code.", body: "Plan, write and refine code with an AI workspace built to help you move from problem to implementation.", icon: Code2 },
  { id: "builder", label: "App builder", eyebrow: "MAKE THE IDEA REAL", title: "Turn a prompt into a product.", body: "Shape websites and apps from a simple starting point, then iterate on the details until they feel right.", icon: Workflow },
  { id: "api", label: "API keys", eyebrow: "READY TO INTEGRATE", title: "Put your workflows to work anywhere.", body: "Create and manage API keys to connect your Hudby workspace with your own products and applications.", icon: KeyRound },
  { id: "affiliate", label: "Affiliate", eyebrow: "GROW TOGETHER", title: "Share Hudby. Earn from referrals.", body: "Turn recommendations into rewards with a dedicated affiliate experience and clear referral tracking.", icon: Radio },
  { id: "language", label: "Languages", eyebrow: "WORK YOUR WAY", title: "A workspace that speaks your language.", body: "Switch languages and make the experience feel natural, wherever you work from.", icon: Globe2 },
];

function ProductPreview({ feature }) {
  const connectorItems = [
    { name: "Notion", detail: "Workspace connected", mark: "N", color: "notion" },
    { name: "GitHub", detail: "Repositories synced", mark: "⌘", color: "github" },
    { name: "Linear", detail: "Issues ready", mark: "L", color: "linear" },
  ];
  const botItems = [
    { name: "Research assistant", detail: "Knowledge · Web · Files", mark: "R" },
    { name: "Customer support", detail: "Docs · Help center", mark: "S" },
  ];
  const sourceItems = [
    { name: "Product strategy", detail: "notion.so / strategy", mark: "N" },
    { name: "API documentation", detail: "docs.hudby.io / api", mark: "↗" },
    { name: "Launch research", detail: "Saved 2 min ago", mark: "⌕" },
  ];

  return (
    <div className="auth-preview-wrap">
      <div className="auth-preview-glow" />
      <div className="auth-preview">
        <div className="auth-preview-top">
          <div className="auth-preview-brand"><span className="auth-preview-mark"><Sparkles size={12} /></span><b>hudby</b><span className="auth-preview-divider">/</span><span className="auth-preview-muted">{feature.label}</span></div>
          <div className="auth-preview-top-right"><span className="auth-live-dot" /> <span>WORKSPACE</span><span className="auth-avatar">M</span></div>
        </div>
        <div className="auth-preview-body">
          <div className="auth-preview-sidebar">
            <span className="auth-side-line active"><MessageSquare size={13} /></span>
            <span className="auth-side-line"><Plug size={13} /></span>
            <span className="auth-side-line"><Bot size={13} /></span>
            <span className="auth-side-line"><Code2 size={13} /></span>
            <span className="auth-side-line"><KeyRound size={13} /></span>
          </div>
          <div className="auth-preview-content">
            <div className="auth-preview-heading">
              <div><span className="auth-preview-kicker">YOUR WORKSPACE</span><div className="auth-preview-title">{feature.label}</div></div>
              <span className="auth-preview-action"><ArrowUpRight size={14} /></span>
            </div>

            {feature.id === "chat" && <div className="mock-chat">
              <div className="mock-chat-user"><span className="mock-avatar">M</span><div><small>YOU</small><p>Turn this idea into a launch plan.</p></div></div>
              <div className="mock-chat-answer"><span className="mock-ai-mark"><Sparkles size={12}/></span><div><small>HUDBY</small><p>Here’s a clear path to get it moving.</p><div className="mock-checkline"><Check size={11}/> Define your launch goals</div><div className="mock-checkline"><Check size={11}/> Map the key milestones</div><div className="mock-checkline"><Check size={11}/> Turn the plan into action</div></div></div>
              <div className="mock-chat-input">Ask Hudby anything... <span><ArrowUpRight size={13}/></span></div>
            </div>}

            {feature.id === "connectors" && <div className="mock-connector-grid">{connectorItems.map((item) => <div className="mock-connector-card" key={item.name}><span className={`mock-app-mark ${item.color}`}>{item.mark}</span><b>{item.name}</b><small>{item.detail}</small><span className="mock-connected"><Check size={10}/> Connected</span></div>)}</div>}

            {feature.id === "bots" && <div className="mock-bot-list">{botItems.map((item, i) => <div className="mock-bot-card" key={item.name}><span className={`mock-bot-avatar mock-bot-${i}`}>{item.mark}</span><div><b>{item.name}</b><small>{item.detail}</small></div><span className="mock-bot-status">ACTIVE</span></div>)}<div className="mock-bot-create"><span>＋</span> Create a new bot</div></div>}

            {feature.id === "sources" && <div className="mock-source-list">{sourceItems.map(item => <div className="mock-source-card" key={item.name}><span className="mock-source-icon">{item.mark}</span><div><b>{item.name}</b><small>{item.detail}</small></div><ArrowUpRight size={12}/></div>)}</div>}

            {feature.id === "code" && <div className="mock-code-window"><div className="mock-code-tabs"><span>◉</span><span>App.jsx</span><span className="mock-code-live">● saved</span></div><div className="mock-code-lines"><div><i>1</i><span><em>import</em> {'{'} createApp {'}'} <em>from</em> <strong>"@hudby/sdk"</strong>;</span></div><div><i>2</i><span></span></div><div><i>3</i><span><em>const</em> app = <b>createApp</b>();</span></div><div><i>4</i><span>app.<b>launch</b>({'{'} mode: <strong>"ready"</strong> {'}'});</span></div><div><i>5</i><span><em>export default</em> app;</span></div></div><div className="mock-code-footer"><span><span className="auth-live-dot"/> No errors</span><span>JavaScript · UTF-8</span></div></div>}

            {feature.id === "builder" && <div className="mock-builder"><div className="mock-builder-toolbar"><span>◉</span><span>Preview / desktop</span><span>↗</span></div><div className="mock-builder-canvas"><div className="mock-builder-nav"><b>northstar</b><span>PRODUCT&nbsp;&nbsp; ABOUT&nbsp;&nbsp; CONTACT</span></div><div className="mock-builder-hero"><small>BUILT WITH HUDBY</small><strong>Make your next<br/>big idea real.</strong><span>Thoughtful tools for ambitious teams.</span><i>Explore the product&nbsp; ↗</i></div><div className="mock-builder-cards"><span/><span/><span/></div></div></div>}

            {feature.id === "api" && <div className="mock-api"><div className="mock-api-key"><div><small>PRODUCTION API KEY</small><b>hb_live_••••••••••••8f2a</b></div><span><Check size={12}/></span></div><div className="mock-api-stats"><div><small>REQUESTS TODAY</small><b>12,480</b><span>↑ 18.2%</span></div><div><small>SUCCESS RATE</small><b>99.98%</b><span>Last 24 hours</span></div></div><div className="mock-api-chart"><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/></div><div className="mock-api-footer"><span className="auth-live-dot"/> API operational <span>View usage&nbsp; ↗</span></div></div>}

            {feature.id === "affiliate" && <div className="mock-affiliate"><div className="mock-affiliate-main"><small>YOUR REFERRAL EARNINGS</small><strong>$2,840<span>.50</span></strong><em>↑ 12.8% this month</em><div className="mock-affiliate-bars">{[28,42,34,55,44,68,49,82,60,92,72,100].map((v,i)=><i key={i} style={{height:`${v}%`}}/>)}</div></div><div className="mock-affiliate-stats"><div><small>REFERRALS</small><b>128</b></div><div><small>CONVERSION</small><b>8.4%</b></div><div><small>ACTIVE</small><b>42</b></div></div></div>}

            {feature.id === "language" && <div className="mock-language"><div className="mock-language-head"><span>🌐</span><div><b>Display language</b><small>Choose how Hudby appears to you</small></div></div>{[["English","EN","Selected"],["Français","FR",""],["Español","ES",""],["Deutsch","DE",""]].map(([name,code,status])=><div className={`mock-language-row ${status ? "selected" : ""}`} key={code}><span className="mock-language-code">{code}</span><b>{name}</b>{status && <span className="mock-language-selected"><Check size={11}/> Selected</span>}</div>)}</div>}
          </div>
        </div>
        <div className="auth-preview-foot"><span><Zap size={11} /> Less switching. More momentum.</span><span>HUDBY&nbsp; / &nbsp;01</span></div>
      </div>
      <div className="auth-float-card auth-float-top"><span className="auth-float-icon"><Sparkles size={14} /></span><span>One connected workspace</span><span className="auth-float-check"><Check size={12} /></span></div>
      <div className="auth-float-card auth-float-bottom"><span className="auth-float-pulse" /> Built to move with you</div>
    </div>
  );
}

export default function AuthLayout({ icon: _Icon, title, subtitle, footer, children }) {
  const [active, setActive] = useState(0);
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (reduceMotion) return undefined;
    const timer = window.setInterval(() => setActive((current) => (current + 1) % FEATURES.length), 4800);
    return () => window.clearInterval(timer);
  }, [reduceMotion]);

  const feature = FEATURES[active];
  return (
    <main className="auth-experience">
      <div className="auth-backdrop" aria-hidden="true"><div className="auth-backdrop-grid" /><div className="auth-backdrop-fiber" /><div className="auth-backdrop-orb auth-orb-one" /><div className="auth-backdrop-orb auth-orb-two" /></div>
      <div className="auth-shell">
        <section className="auth-showcase" aria-label="Discover Hudby">
          <div className="auth-showcase-brand"><HudbyLogo size={34} /><span>hudby</span><span className="auth-brand-divider">/</span><span className="auth-brand-caption">YOUR AI WORKSPACE</span></div>
          <div className="auth-showcase-copy">
            <AnimatePresence mode="wait">
              <motion.div key={feature.id} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeOut" }}>
                <div className="auth-eyebrow"><span />{feature.eyebrow}</div>
                <h2>{feature.title}</h2>
                <p>{feature.body}</p>
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="auth-showcase-visual"><AnimatePresence mode="wait"><motion.div key={feature.id} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: reduceMotion ? 0 : 0.22, ease: "easeOut" }}><ProductPreview feature={feature} /></motion.div></AnimatePresence></div>
          <div className="auth-showcase-bottom">
            <div className="auth-feature-controls" role="tablist" aria-label="Hudby features">
              {FEATURES.map((item, index) => <button key={item.id} type="button" role="tab" aria-selected={index === active} aria-label={item.label} title={item.label} onClick={() => setActive(index)} className={`auth-feature-dot ${index === active ? "is-active" : ""}`}>{index === active && <span>{item.label}</span>}</button>)}
            </div>
            <div className="auth-slide-count"><span>{String(active + 1).padStart(2, "0")}</span> / {String(FEATURES.length).padStart(2, "0")}</div>
          </div>
        </section>
        <aside className="auth-form-panel">\n          <div className="auth-ghost-bg" aria-hidden="true"><GhostFibers glowColor="#8b5cf6" lineColor="#d9c8ff" secondaryColor="#514080" gradient="depth" speed={0.16} scale={0.92} rotation={12} rollSpeed={0.035} layers={2} waves={0.72} twist={0.85} threads={30} volume={0.45} spread={0.8} density={0.62} thickness={0.7} flow={0.16} fiberStyle="lines" tips={0.12} foldGlow={0.55} perspective={0.48} depthOfField={0.35} focusDepth={0} particles={0.12} sparkle={0.18} glow={0.3} brightness={0.68} vignette={0.65} grain={0.012} mouseInteraction={false} hoverEffect="none" pulseOnClick={false} intro={false} dpr={1} /></div>
          <div className="auth-form-top"><span className="auth-form-logo"><HudbyLogo size={28} /></span><span className="auth-form-secure"><span /> SECURE ACCESS</span></div>
          <div className="auth-form-content">
            <div className="auth-form-heading"><div className="auth-form-overline">GET STARTED WITH HUDBY</div><h1>{title}</h1><p>{subtitle}</p></div>
            {children}
            {footer && <div className="auth-form-footer">{footer}</div>}
          </div>
          <div className="auth-form-bottom"><span>By continuing, you agree to our policies.</span><span className="auth-form-lock"><KeyRound size={12} /> Secure sign-in</span></div>
        </aside>
      </div>
      <style>{`
        .auth-experience{--auth-accent:#a78bfa;position:relative;isolation:isolate;min-height:100svh;height:100svh;overflow:hidden;display:grid;place-items:center;padding:clamp(14px,2.8vw,42px);background:#08090d;color:#f7f7fb;font-family:var(--font-body,Inter,system-ui,sans-serif)}
        .auth-backdrop{position:absolute;inset:0;z-index:-1;overflow:hidden;background:radial-gradient(ellipse at 20% 8%,rgba(93,59,170,.22),transparent 42%),radial-gradient(ellipse at 85% 90%,rgba(49,70,133,.18),transparent 40%),#08090d}
        .auth-backdrop-grid{position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.026) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.026) 1px,transparent 1px);background-size:52px 52px;mask-image:radial-gradient(ellipse at center,#000 10%,transparent 78%)}
        .auth-backdrop-fiber{position:absolute;inset:-35%;opacity:.12;background:repeating-radial-gradient(ellipse at 52% 46%,transparent 0 22px,rgba(167,139,250,.1) 23px,transparent 24px 42px);transform:rotate(-17deg)}
        .auth-backdrop-orb{position:absolute;width:40vw;height:40vw;border-radius:50%;filter:blur(95px);opacity:.12;pointer-events:none}.auth-orb-one{background:#8055e8;top:-25%;left:-12%}.auth-orb-two{background:#3759c8;bottom:-30%;right:-12%}
        
        .auth-shell{width:min(1320px,100%);height:min(790px,calc(100svh - 2 * clamp(14px,2.8vw,42px)));min-height:570px;display:grid;grid-template-columns:minmax(0,1.95fr) minmax(350px,.95fr);border:1px solid rgba(255,255,255,.13);border-radius:26px;overflow:hidden;background:rgba(14,15,21,.88);box-shadow:0 36px 120px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.025) inset;backdrop-filter:blur(28px)}
        .auth-showcase{position:relative;min-width:0;display:flex;flex-direction:column;padding:clamp(28px,4vw,54px);background:linear-gradient(145deg,rgba(28,25,42,.78),rgba(13,15,23,.55) 60%,rgba(16,19,31,.85));border-right:1px solid rgba(255,255,255,.09);overflow:hidden}
        .auth-showcase:before{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 52% 65%,rgba(123,92,220,.12),transparent 48%)}
        .auth-showcase-brand{position:relative;display:flex;align-items:center;gap:10px;font-size:17px;font-weight:700;letter-spacing:-.04em}.auth-brand-divider{color:rgba(255,255,255,.25);font-weight:400}.auth-brand-caption{font-size:9px;letter-spacing:.2em;color:#858396;font-weight:600}
        .auth-showcase-copy{position:relative;z-index:1;margin-top:clamp(28px,5vh,56px);max-width:630px;min-height:150px}
        .auth-eyebrow{display:flex;align-items:center;gap:9px;color:#c4b5fd;font-size:10px;letter-spacing:.2em;font-weight:700;margin-bottom:15px}.auth-eyebrow span{width:6px;height:6px;border-radius:50%;background:#a78bfa;box-shadow:0 0 12px #a78bfa}
        .auth-showcase-copy h2{font-size:clamp(27px,3.2vw,44px);line-height:1.08;letter-spacing:-.055em;font-weight:650;max-width:600px;margin:0;color:#fbfaff}.auth-showcase-copy p{font-size:clamp(12px,1.05vw,14px);line-height:1.7;color:#a5a4b5;max-width:510px;margin:15px 0 0}
        .auth-showcase-visual{position:relative;flex:1;min-height:190px;display:flex;align-items:center;justify-content:center;margin:12px 0 16px;perspective:1200px}
        .auth-preview-wrap{position:relative;width:min(100%,610px);padding:8px 18px 18px}.auth-preview-glow{position:absolute;inset:15% 8%;border-radius:50%;background:rgba(116,82,210,.25);filter:blur(70px)}
        .auth-preview{position:relative;z-index:1;border:1px solid rgba(255,255,255,.15);border-radius:15px;background:linear-gradient(145deg,rgba(30,31,43,.98),rgba(17,18,27,.98));box-shadow:0 28px 65px rgba(0,0,0,.42),0 1px 0 rgba(255,255,255,.08) inset;overflow:hidden;transform:none}
        .auth-preview-top{height:43px;display:flex;align-items:center;justify-content:space-between;padding:0 15px;border-bottom:1px solid rgba(255,255,255,.08);font-size:11px;font-weight:650;color:#e9e7f4}.auth-preview-mark{width:21px;height:21px;display:grid;place-items:center;border-radius:7px;background:rgba(167,139,250,.16);color:#c4b5fd}.auth-preview-divider{color:#555467}.auth-preview-muted{color:#858497;font-weight:450}.auth-live-dot{width:6px;height:6px;border-radius:50%;display:inline-block;background:#48d6a0;box-shadow:0 0 9px rgba(72,214,160,.55)}
        .auth-preview-body{display:flex;min-height:215px}.auth-preview-sidebar{width:49px;flex-shrink:0;padding:15px 9px;display:flex;flex-direction:column;align-items:center;gap:12px;border-right:1px solid rgba(255,255,255,.07)}.auth-side-line{width:29px;height:29px;display:grid;place-items:center;border-radius:8px;color:#77778a}.auth-side-line.active{color:#d5c7ff;background:rgba(167,139,250,.16)}
        .auth-preview-content{flex:1;min-width:0;padding:18px 21px}.auth-preview-heading{display:flex;align-items:center;justify-content:space-between;margin-bottom:13px}.auth-preview-kicker{font-size:8px;letter-spacing:.16em;color:#77778c;font-weight:700}.auth-preview-title{font-size:16px;letter-spacing:-.03em;font-weight:650;margin-top:3px}.auth-preview-action{width:25px;height:25px;border:1px solid rgba(255,255,255,.1);border-radius:7px;display:grid;place-items:center;color:#aaa4c5}
        .auth-preview-list{display:flex;flex-direction:column;gap:7px}.auth-preview-row{min-height:35px;padding:0 10px;display:flex;align-items:center;gap:10px;border:1px solid rgba(255,255,255,.065);border-radius:8px;background:rgba(255,255,255,.025);font-size:10px}.auth-preview-row-icon{color:#a995ec;display:flex}.auth-preview-row-name{color:#d7d5e2;font-weight:550}.auth-preview-row-value{margin-left:auto;color:#9291a3;font-size:9px}.auth-preview-row-value.is-good{color:#65d6a8}.auth-row-dot{width:6px;height:6px;border-radius:50%;background:#a78bfa;display:inline-block}.auth-preview-row-code{color:#aaa2c7;font-family:var(--font-mono,monospace);font-size:10px}
        .auth-preview-prompt{margin-top:12px;height:32px;border:1px solid rgba(255,255,255,.1);border-radius:8px;display:flex;align-items:center;justify-content:space-between;padding:0 9px;color:#77778b;font-size:9px}.auth-prompt-send{width:20px;height:20px;display:grid;place-items:center;background:#9876ed;color:white;border-radius:6px}.auth-preview-build{display:flex;align-items:center;gap:8px;color:#a5a2b6;font-size:9px;margin-top:10px}.auth-preview-build span:last-child{margin-left:auto;color:#a78bfa}
        .auth-preview-foot{height:31px;padding:0 14px;display:flex;align-items:center;justify-content:space-between;border-top:1px solid rgba(255,255,255,.07);font-size:8px;color:#77778b;letter-spacing:.04em}.auth-preview-foot span:first-child{display:flex;align-items:center;gap:5px;color:#aaa1c8}
        .auth-float-card{position:absolute;z-index:2;display:flex;align-items:center;gap:8px;padding:9px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(27,27,39,.94);box-shadow:0 12px 32px rgba(0,0,0,.3);font-size:9px;color:#d6d3e3;white-space:nowrap}.auth-float-top{top:0;right:0}.auth-float-bottom{bottom:0;left:0;color:#aaa6bc}.auth-float-icon{color:#c4b5fd}.auth-float-check{color:#5fdaa5}.auth-float-pulse{width:6px;height:6px;border-radius:50%;background:#a78bfa;box-shadow:0 0 8px #a78bfa}
        .auth-showcase-bottom{position:relative;display:flex;align-items:center;justify-content:space-between;gap:15px}.auth-feature-controls{display:flex;align-items:center;gap:7px;flex-wrap:wrap}.auth-feature-dot{height:5px;width:13px;border:0;border-radius:10px;padding:0;background:rgba(255,255,255,.22);cursor:pointer;transition:width .25s,background .25s;display:flex;align-items:center;justify-content:center}.auth-feature-dot.is-active{width:auto;min-width:58px;height:24px;padding:0 10px;background:rgba(167,139,250,.17);border:1px solid rgba(167,139,250,.36);color:#d9ccff}.auth-feature-dot span{font-size:9px;font-weight:600;white-space:nowrap}.auth-feature-dot:focus-visible{outline:2px solid #c4b5fd;outline-offset:3px}.auth-slide-count{font-size:9px;letter-spacing:.12em;color:#77778a;white-space:nowrap}.auth-slide-count span{color:#d6c8ff;font-weight:700}
        .auth-form-panel{position:relative;isolation:isolate;display:flex;flex-direction:column;justify-content:space-between;min-width:0;padding:clamp(26px,3.3vw,44px);overflow:hidden;background:linear-gradient(160deg,rgba(18,17,29,.96),rgba(12,13,20,.98) 78%)}\n        .auth-ghost-bg{position:absolute;inset:0;z-index:-1;opacity:.72;pointer-events:none;mask-image:linear-gradient(180deg,#000 0%,rgba(0,0,0,.86) 58%,rgba(0,0,0,.48) 100%)}.auth-ghost-bg:after{content:"";position:absolute;inset:0;background:linear-gradient(160deg,rgba(20,17,33,.18),rgba(11,12,19,.72));pointer-events:none}.auth-ghost-bg .ghost-fibers-container{position:absolute;inset:0;width:100%;height:100%}.auth-ghost-bg canvas{opacity:.9}.auth-form-top{position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between}.auth-form-logo{display:flex;align-items:center}.auth-form-secure{display:flex;align-items:center;gap:7px;font-size:8px;letter-spacing:.16em;color:#858395;font-weight:700}.auth-form-secure span{width:6px;height:6px;border-radius:50%;background:#5ad6a2;box-shadow:0 0 9px rgba(90,214,162,.5)}
        .auth-form-content{position:relative;z-index:1;width:100%;max-width:370px;margin:auto}.auth-form-heading{margin-bottom:30px}.auth-form-overline{font-size:9px;letter-spacing:.18em;font-weight:700;color:#a995ed;margin-bottom:12px}.auth-form-heading h1{font-size:clamp(25px,2.3vw,32px);font-weight:650;letter-spacing:-.05em;color:#fbfaff;margin:0}.auth-form-heading p{font-size:12px;line-height:1.6;color:#9694a6;margin:8px 0 0}
        .auth-form-panel label{color:#c9c6d5}.auth-form-panel input:not([type=checkbox]){background:rgba(255,255,255,.045)!important;border:1px solid rgba(255,255,255,.12)!important;color:#f5f3fb!important;border-radius:10px!important}.auth-form-panel input:not([type=checkbox]):focus{border-color:rgba(167,139,250,.7)!important;box-shadow:0 0 0 3px rgba(167,139,250,.12)!important}.auth-form-panel input::placeholder{color:#777587!important}.auth-form-panel a{color:#c4b5fd!important}.auth-form-panel button.hudby-glass-btn{min-height:48px;border-radius:10px;box-shadow:0 8px 22px rgba(124,92,220,.18)}.auth-form-panel button:focus-visible{outline:2px solid #c4b5fd;outline-offset:3px}.auth-form-panel [role=alert]{border:1px solid rgba(248,113,113,.18);border-radius:9px}.auth-form-footer{font-size:11px;line-height:1.6;color:#858395;margin-top:18px}.auth-form-bottom{position:relative;z-index:1;display:flex;justify-content:space-between;gap:8px;align-items:center;font-size:9px;color:#747284}.auth-form-lock{display:flex;align-items:center;gap:5px;color:#9290a2;white-space:nowrap}

        .auth-preview-brand{display:flex;align-items:center;gap:8px}.auth-preview-brand b{font-size:11px;letter-spacing:-.03em}.auth-preview-top-right{display:flex;align-items:center;gap:7px;color:#77778b;font-size:8px;letter-spacing:.1em}.auth-avatar{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(135deg,#8b5cf6,#4f46e5);color:#fff;font-size:9px;font-weight:700;margin-left:5px}
        .mock-chat{display:flex;flex-direction:column;gap:11px}.mock-chat-user,.mock-chat-answer{display:flex;gap:9px;align-items:flex-start}.mock-avatar,.mock-ai-mark{width:23px;height:23px;flex:0 0 23px;border-radius:7px;display:grid;place-items:center;background:rgba(255,255,255,.07);color:#c5c0d7;font-size:9px;font-weight:700}.mock-ai-mark{background:rgba(167,139,250,.17);color:#c4b5fd}.mock-chat small,.mock-api small,.mock-affiliate small{display:block;font-size:7px;letter-spacing:.13em;color:#858397;font-weight:700;margin-bottom:4px}.mock-chat p{margin:0 0 4px;color:#e1dfeb;font-size:10px}.mock-chat-answer p{color:#c8c4d8}.mock-checkline{display:flex;align-items:center;gap:6px;color:#a8a5b8;font-size:9px;line-height:1.8}.mock-checkline svg{color:#62d5a4}.mock-chat-input{height:29px;display:flex;align-items:center;justify-content:space-between;padding:0 8px;border:1px solid rgba(255,255,255,.1);border-radius:7px;color:#77778a;font-size:8px;margin-top:1px}.mock-chat-input span{width:19px;height:19px;border-radius:5px;background:#8b6be7;color:#fff;display:grid;place-items:center}
        .mock-connector-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.mock-connector-card{min-width:0;padding:12px 9px;border:1px solid rgba(255,255,255,.08);border-radius:9px;background:linear-gradient(145deg,rgba(255,255,255,.045),rgba(255,255,255,.015));display:flex;flex-direction:column;align-items:flex-start;gap:6px}.mock-app-mark{width:25px;height:25px;border-radius:7px;display:grid;place-items:center;font-size:12px;font-weight:800;background:#f0eee8;color:#242424}.mock-app-mark.github{background:#262631;color:#fff}.mock-app-mark.linear{background:#5e56cf;color:#fff}.mock-connector-card b,.mock-bot-card b,.mock-source-card b{font-size:9px;color:#e4e1ed}.mock-connector-card small,.mock-bot-card small,.mock-source-card small{font-size:7px;color:#89879a;white-space:nowrap}.mock-connected{display:flex;align-items:center;gap:3px;color:#68d5a8;font-size:7px;margin-top:3px}
        .mock-bot-list,.mock-source-list{display:flex;flex-direction:column;gap:7px}.mock-bot-card,.mock-source-card{display:flex;align-items:center;gap:9px;padding:9px 10px;border:1px solid rgba(255,255,255,.07);border-radius:8px;background:rgba(255,255,255,.025)}.mock-bot-avatar{width:27px;height:27px;display:grid;place-items:center;border-radius:8px;background:rgba(139,92,246,.2);color:#c7b7ff;font-size:10px;font-weight:700}.mock-bot-1{background:rgba(59,130,246,.16);color:#9dc7ff}.mock-bot-card>div,.mock-source-card>div{display:flex;flex-direction:column;gap:3px;min-width:0}.mock-bot-status{margin-left:auto;font-size:7px;letter-spacing:.1em;color:#6bd6aa}.mock-bot-create{padding:7px 10px;border:1px dashed rgba(167,139,250,.28);border-radius:7px;color:#b8a7ec;font-size:8px}.mock-bot-create span{font-size:12px;margin-right:6px}.mock-source-icon{width:25px;height:25px;border-radius:7px;display:grid;place-items:center;background:rgba(167,139,250,.13);color:#c6b5ff;font-size:12px}.mock-source-card>svg{margin-left:auto;color:#7f7d91}
        .mock-code-window,.mock-api,.mock-affiliate,.mock-language{border:1px solid rgba(255,255,255,.09);border-radius:9px;background:rgba(9,10,16,.55);overflow:hidden}.mock-code-tabs{height:29px;display:flex;align-items:center;gap:8px;padding:0 10px;border-bottom:1px solid rgba(255,255,255,.07);font-size:8px;color:#aaa6ba}.mock-code-tabs>span:first-child{color:#b8a1ff}.mock-code-live{margin-left:auto;color:#69d5a9;font-size:7px}.mock-code-lines{padding:9px 0;font-family:var(--font-mono,monospace);font-size:8px;line-height:1.9;color:#c9c5d7}.mock-code-lines>div{display:flex;gap:13px}.mock-code-lines i{width:20px;text-align:right;color:#5e5b6e;font-style:normal}.mock-code-lines em{color:#c29bff;font-style:normal}.mock-code-lines strong{color:#a6d9bb;font-weight:500}.mock-code-lines b{color:#8fc7ff;font-weight:500}.mock-code-footer{height:24px;padding:0 9px;border-top:1px solid rgba(255,255,255,.06);display:flex;align-items:center;justify-content:space-between;font-size:7px;color:#77768a}.mock-code-footer>span:first-child{display:flex;align-items:center;gap:5px;color:#69d5a9}
        .mock-builder{border:1px solid rgba(255,255,255,.1);border-radius:9px;overflow:hidden;background:#171824}.mock-builder-toolbar{height:25px;display:flex;align-items:center;gap:8px;padding:0 9px;background:#20212d;color:#8e8b9e;font-size:7px}.mock-builder-toolbar span:first-child{color:#9f88ef}.mock-builder-toolbar span:last-child{margin-left:auto}.mock-builder-canvas{margin:7px;border-radius:5px;overflow:hidden;background:linear-gradient(135deg,#1c2940,#26213e 60%,#3a2850)}.mock-builder-nav{height:26px;display:flex;align-items:center;justify-content:space-between;padding:0 10px;color:#dcd8ec;font-size:6px}.mock-builder-nav b{font-size:8px}.mock-builder-hero{padding:12px 15px 10px;display:flex;flex-direction:column;align-items:flex-start;gap:5px}.mock-builder-hero small{font-size:6px;letter-spacing:.15em;color:#b7a5f5}.mock-builder-hero strong{font-size:17px;line-height:1.04;letter-spacing:-.05em;color:#fff}.mock-builder-hero>span{font-size:7px;color:#b5b3c7}.mock-builder-hero i{margin-top:3px;padding:5px 8px;border-radius:4px;background:#a78bfa;color:#191324;font-size:7px;font-style:normal;font-weight:700}.mock-builder-cards{display:flex;gap:5px;padding:0 15px 10px}.mock-builder-cards span{height:17px;flex:1;border:1px solid rgba(255,255,255,.12);border-radius:3px;background:rgba(255,255,255,.08)}
        .mock-api{padding:11px}.mock-api-key{display:flex;justify-content:space-between;align-items:center;padding:8px 9px;border:1px solid rgba(255,255,255,.08);border-radius:7px;background:rgba(255,255,255,.025)}.mock-api-key b{font-family:var(--font-mono,monospace);font-size:9px;color:#d9d3ed;font-weight:500}.mock-api-key>span{width:21px;height:21px;border-radius:6px;display:grid;place-items:center;background:rgba(52,211,153,.12);color:#68d5a8}.mock-api-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:9px}.mock-api-stats>div{padding:9px;border-radius:7px;background:rgba(255,255,255,.035)}.mock-api-stats b{display:block;font-size:17px;letter-spacing:-.04em;color:#f0edf8}.mock-api-stats span{font-size:7px;color:#68d5a8}.mock-api-stats>div+div span{color:#858397}.mock-api-chart{height:36px;display:flex;align-items:flex-end;gap:4px;padding:4px 2px 0;margin-top:6px}.mock-api-chart span{flex:1;border-radius:3px 3px 0 0;background:linear-gradient(180deg,#a78bfa,rgba(139,92,246,.15));opacity:.85}.mock-api-chart span:nth-child(3n){opacity:.55}.mock-api-footer{display:flex;align-items:center;gap:6px;padding-top:7px;border-top:1px solid rgba(255,255,255,.06);font-size:7px;color:#68d5a8}.mock-api-footer>span:last-child{margin-left:auto;color:#a89bcf}
        .mock-affiliate{padding:11px}.mock-affiliate-main{padding:9px 10px;border:1px solid rgba(167,139,250,.13);border-radius:7px;background:linear-gradient(120deg,rgba(139,92,246,.12),rgba(255,255,255,.02))}.mock-affiliate-main strong{display:block;font-size:25px;letter-spacing:-.06em;color:#f4f0ff}.mock-affiliate-main strong span{font-size:13px;color:#bcb4d1}.mock-affiliate-main em{font-size:7px;color:#69d5a9;font-style:normal}.mock-affiliate-bars{height:35px;display:flex;align-items:flex-end;gap:5px;margin-top:8px}.mock-affiliate-bars i{flex:1;border-radius:3px 3px 0 0;background:linear-gradient(180deg,#b69aff,rgba(139,92,246,.18))}.mock-affiliate-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-top:8px}.mock-affiliate-stats>div{padding:7px;border-radius:6px;background:rgba(255,255,255,.035)}.mock-affiliate-stats b{font-size:12px;color:#e9e5f4}
        .mock-language{padding:10px}.mock-language-head{display:flex;align-items:center;gap:9px;padding:3px 2px 10px}.mock-language-head>span{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;background:rgba(139,92,246,.15);font-size:14px}.mock-language-head>div{display:flex;flex-direction:column;gap:3px}.mock-language-head b{font-size:9px;color:#e4e0ee}.mock-language-head small{font-size:7px;color:#88869a}.mock-language-row{height:30px;display:flex;align-items:center;gap:8px;padding:0 7px;border-top:1px solid rgba(255,255,255,.055);color:#c6c2d2;font-size:8px}.mock-language-code{width:19px;height:17px;display:grid;place-items:center;border-radius:4px;background:rgba(255,255,255,.06);color:#a7a3b6;font-size:7px}.mock-language-selected{margin-left:auto;display:flex;align-items:center;gap:4px;color:#69d5a8;font-size:7px}.mock-language-row.selected{background:rgba(139,92,246,.08)}
        @media(max-width:900px){.auth-experience{height:auto;min-height:100svh;overflow:auto;padding:18px}.auth-shell{height:auto;min-height:0;grid-template-columns:1fr;max-width:620px}.auth-showcase{min-height:490px;padding:28px;border-right:0;border-bottom:1px solid rgba(255,255,255,.09)}.auth-showcase-copy{margin-top:28px;min-height:128px}.auth-showcase-visual{min-height:190px}.auth-form-panel{min-height:470px;padding:28px}.auth-form-content{padding:30px 0}.auth-showcase-bottom{margin-top:4px}}
        @media(max-width:520px){.auth-experience{padding:0}.auth-shell{border-radius:0;border-left:0;border-right:0}.auth-showcase{padding:24px 20px;min-height:460px}.auth-showcase-copy h2{font-size:29px}.auth-showcase-copy p{font-size:12px}.auth-showcase-visual{margin:0 0 12px;min-height:185px}.auth-preview-wrap{padding:8px 4px 16px}.auth-preview-body{min-height:190px}.auth-preview-content{padding:14px 12px}.auth-float-card{font-size:8px;padding:7px 9px}.auth-float-top{right:-2px}.auth-feature-controls{gap:5px}.auth-form-panel{padding:22px 24px;min-height:450px}.auth-form-bottom{font-size:8px}}
        @media(max-height:700px) and (min-width:901px){.auth-shell{min-height:0;height:calc(100svh - 32px)}.auth-showcase{padding:25px 34px}.auth-showcase-copy{margin-top:22px;min-height:120px}.auth-showcase-copy h2{font-size:clamp(25px,2.8vw,36px)}.auth-showcase-visual{min-height:150px}.auth-preview-body{min-height:180px}.auth-form-panel{padding:25px 32px}.auth-form-heading{margin-bottom:20px}}
        @media(prefers-reduced-motion:reduce){.auth-backdrop-fiber{animation:none!important}.auth-feature-dot{transition:none!important}}
      `}</style>
    </main>
  );
}
