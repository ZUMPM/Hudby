import DocsPage, { H2, H3, P, UL, LI } from "@/components/docs/DocsPage";
import Callout from "@/components/docs/Callout";
import DocsFigure from "@/components/docs/DocsFigure";
import {
  TaskSpectrumDiagram,
  ResourceComparisonDiagram,
  EnergyFlowDiagram,
  EfficiencyComparisonTable,
} from "@/components/docs/EfficiencyDiagrams";

const SECTIONS = [
  { id: "the-case", title: "The case for efficiency" },
  { id: "not-every-task", title: "Not every task needs a giant" },
  { id: "hidden-cost", title: "The hidden cost of scale" },
  { id: "right-sized", title: "Right-sized intelligence" },
  { id: "energy", title: "Energy & the environment" },
  { id: "accessibility", title: "Accessibility through efficiency" },
  { id: "future", title: "The future of greener AI" },
  { id: "commitment", title: "Our commitment" },
];

export default function AiEfficiency() {
  return (
    <DocsPage
      title="AI Efficiency"
      description="Why Hudby chooses smarter, more efficient AI — delivering excellent results with significantly less computational power, lower costs, and a smaller environmental footprint."
      category="Our Approach"
      slug="ai-efficiency"
      sections={SECTIONS}
    >
      <H2 id="the-case">The case for efficiency</H2>
      <P>
        Most AI interactions are surprisingly simple: a question, a draft, a snippet of code,
        a quick summary. These everyday tasks don't require the largest, most resource-hungry
        models available. Yet much of the AI industry defaults to exactly that — routing every
        request through massive models, regardless of whether the task actually demands it.
      </P>
      <P>
        Hudby takes a different approach. We use carefully optimized, efficient AI models
        designed to deliver excellent results for the majority of tasks — using a fraction of
        the computational power. This isn't a compromise on quality. It's a deliberate design
        decision that benefits your experience, your wallet, and the planet.
      </P>
      <Callout type="info" title="The core idea">
        Match the model to the task. Most interactions need a capable, efficient model — not the
        largest one available. Using less compute when less is enough is smarter engineering, not
        a lesser experience.
      </Callout>

      <H2 id="not-every-task">Not every task needs a giant</H2>
      <P>
        Think about how you use AI day to day. The vast majority of interactions fall into a
        handful of categories:
      </P>
      <UL>
        <LI>Asking a question and getting an answer</LI>
        <LI>Drafting or editing text — emails, messages, documents</LI>
        <LI>Generating a code snippet or function</LI>
        <LI>Summarizing content or extracting key points</LI>
        <LI>Translating between languages</LI>
        <LI>Brainstorming ideas or outlines</LI>
      </UL>
      <P>
        None of these require a model with hundreds of billions of parameters. They require a
        model that understands language, follows instructions, and responds clearly. Efficient
        models are built to do exactly that — and they do it well.
      </P>
      <P>
        The largest, most resource-intensive models from providers like Claude and OpenAI have
        their place. Deep reasoning, novel research, and highly complex analysis can benefit
        from additional capacity. But these represent a small fraction of real-world usage.
        Using a massive model for a quick question is like using a freight train to deliver a
        letter.
      </P>
      <DocsFigure caption="The majority of real-world AI tasks fall well within the capabilities of efficient models. Only a small fraction truly requires the largest, most resource-intensive options.">
        <TaskSpectrumDiagram />
      </DocsFigure>

      <H2 id="hidden-cost">The hidden cost of scale</H2>
      <P>
        Every AI response requires computation. Larger models mean:
      </P>
      <UL>
        <LI><strong>More parameters</strong> to process per token generated</LI>
        <LI><strong>More memory</strong> required to hold the model during inference</LI>
        <LI><strong>More electricity</strong> consumed per response</LI>
        <LI><strong>More heat</strong> generated per inference, requiring more cooling</LI>
        <LI><strong>More cost</strong> passed through to the user</LI>
      </UL>
      <P>
        These costs are real, and they scale with model size. When an AI platform routes every
        request through the largest available model, it consumes resources the task doesn't
        need — and passes those costs to users and the environment.
      </P>
      <DocsFigure caption="Resource-intensive models require substantially more compute, energy, and cost per response than efficient models — for tasks that don't demand the extra capacity.">
        <ResourceComparisonDiagram />
      </DocsFigure>

      <H2 id="right-sized">Right-sized intelligence</H2>
      <P>
        The key insight is simple: match the model to the task. Efficient models are trained and
        optimized to handle the full range of everyday AI interactions — chat, drafting, coding,
        analysis — with quality that meets or exceeds what most users need. They achieve this
        through:
      </P>
      <UL>
        <LI><strong>Focused training</strong> on high-quality data, so the model learns what matters most</LI>
        <LI><strong>Optimized architectures</strong> that reduce computational waste during inference</LI>
        <LI><strong>Efficient inference</strong> that minimizes compute per token generated</LI>
        <LI><strong>Caching and reuse</strong> of intermediate results, so follow-up messages cost less</LI>
      </UL>
      <P>
        The result is a model that responds faster, costs less per interaction, and uses fewer
        resources — without sacrificing the quality of the response you receive.
      </P>
      <Callout type="tip" title="Efficiency is an engineering discipline">
        Building an efficient model isn't about cutting corners. It's about investing in smarter
        architectures, better training data, and tighter optimization — so the model does more
        with less. The best engineering is often the kind you don't notice.
      </Callout>

      <H2 id="energy">Energy &amp; the environment</H2>
      <P>
        AI doesn't run on nothing. Every request travels to a data center, where servers process
        it, GPUs perform inference, and cooling systems keep the hardware from overheating. All
        of this requires electricity.
      </P>
      <P>
        Data centers already account for a significant portion of global electricity consumption
        — industry estimates place it at roughly 1–1.5% of worldwide electricity use. And AI is
        accelerating that demand. Researchers project that AI workloads could substantially
        increase data center energy consumption in the coming years. That electricity has to
        come from somewhere, and in much of the world, it comes from power grids that still
        include fossil fuels.
      </P>
      <P>
        By using efficient models, Hudby reduces the computational work required per response.
        Less computation means less electricity, which means a smaller footprint per interaction.
        We don't claim specific environmental savings — we haven't measured them yet. But the
        principle is straightforward: doing more with less is better for the planet.
      </P>
      <DocsFigure caption="Every AI response passes through a chain of energy-consuming steps. Efficient models shrink the first link — computation — which reduces the load on every step that follows.">
        <EnergyFlowDiagram />
      </DocsFigure>
      <Callout type="warning" title="An honest caveat">
        We won't invent statistics or claim proven savings we haven't measured. What we can say
        is that efficient models require less computation per response, and less computation
        means less electricity. The environmental benefit follows from physics, not from
        marketing.
      </Callout>

      <H2 id="accessibility">Accessibility through efficiency</H2>
      <P>
        Efficiency isn't just about the environment. It's about people. When AI is cheaper to
        run, it can be cheaper to use. Efficient models make AI accessible to more people, in
        more places, for more use cases:
      </P>
      <UL>
        <LI><strong>Lower cost per response</strong> means your credits go further</LI>
        <LI><strong>Faster responses</strong> mean less waiting and a smoother experience</LI>
        <LI><strong>Reduced infrastructure requirements</strong> mean the platform scales more easily</LI>
        <LI><strong>Lower barriers to entry</strong> mean more people can benefit from AI</LI>
      </UL>
      <P>
        This is the democratizing power of efficiency. When AI doesn't require enormous resources
        to deliver value, it becomes available to everyone — not just those who can afford
        premium pricing for the largest models.
      </P>

      <H2 id="future">The future of greener AI</H2>
      <P>
        The AI industry is at a crossroads. One path leads toward ever-larger models, ever-greater
        resource consumption, and ever-rising energy demands. The other path leads toward
        efficiency — smarter models, better optimization, and a focus on delivering value without
        waste.
      </P>
      <P>
        Hudby is built on the second path. We believe the future of AI is not just about what
        models can do, but about how efficiently they can do it. Greener AI is not a compromise —
        it's an engineering challenge, and one that efficient models are already addressing.
      </P>
      <P>As the industry evolves, we're committed to:</P>
      <UL>
        <LI>Continuously evaluating and adopting the most efficient models available</LI>
        <LI>Optimizing our infrastructure to reduce waste at every layer</LI>
        <LI>Being transparent about the trade-offs between capability and efficiency</LI>
        <LI>Supporting the development of more sustainable AI practices</LI>
      </UL>

      <H2 id="commitment">Our commitment</H2>
      <P>
        Choosing efficient models is one of the most meaningful decisions an AI platform can
        make. It affects every response, every user, and every kilowatt-hour of electricity
        consumed. At Hudby, we've made that choice deliberately — because we believe AI should
        be smart, fast, affordable, and sustainable.
      </P>
      <P>
        This isn't a marketing position. It's a design principle that shapes how we build, what
        models we select, and how we think about the future of AI.
      </P>
      <EfficiencyComparisonTable />
      <Callout type="success" title="Smarter, not smaller">
        Efficient doesn't mean less capable. It means the model is engineered to deliver the
        results you need without the waste you don't. That's the Hudby approach — and it's how
        we think AI should work for everyone.
      </Callout>
    </DocsPage>
  );
}