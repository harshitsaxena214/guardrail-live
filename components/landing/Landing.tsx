import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Github } from "lucide-react";
import { BrandMark } from "./BrandMark";
import { PatchDiffVisual, ScoreVisual, SwarmVisual } from "./Visuals";
import { Reveal, SplitWords } from "./Motion";

const REPO_URL = "https://github.com/harshitsaxena214/guardrail-live";

const PROVIDERS = ["OpenAI", "Amazon Bedrock", "Gemini", "Groq", "OpenRouter", "vLLM", "Ollama"];

const STEPS = [
  { n: "01", title: "Recon", body: "The planner sends benign probes, profiles the target's domain, tools and guardrails, then writes an attack plan." },
  { n: "02", title: "Attack and judge", body: "Alpha, Beta and Gamma attack in parallel for up to three adaptive turns, graded by an LLM rubric plus a canary scanner." },
  { n: "03", title: "Patch", body: "Critical and high findings become a hardened system prompt and drop-in TypeScript and Python guardrail middleware." },
  { n: "04", title: "Re-test", body: "The verifier replays the exact winning exploits against the patched target. No hand-waving, just replays." },
  { n: "05", title: "Report", body: "A before and after security score, per-vector exposure, and a Markdown report you can hand to anyone." },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-black text-white antialiased">
      <Nav />
      <Hero />
      <Providers />
      <Features />
      <HowItWorks />
      <Finale />
      <Footer />
    </div>
  );
}

function Nav() {
  return (
    <header className="fixed inset-x-0 top-0 z-50 bg-gradient-to-b from-black/85 via-black/40 to-transparent pb-6">
      <nav className="mx-auto mt-4 flex max-w-[1180px] items-center justify-between gap-4 px-5">
        <Link href="/" className="flex items-center gap-2.5" aria-label="GuardRail Live home">
          <BrandMark className="h-8 w-8" />
          <span className="hidden text-[15px] font-semibold tracking-[-0.01em] sm:inline">GuardRail Live</span>
        </Link>
        <div className="flex items-center gap-1 rounded-full border border-white/10 bg-black/40 p-1 pl-2 text-[13px] backdrop-blur-xl">
          <a href="#features" className="hidden rounded-full px-3 py-1.5 text-white/70 transition-colors hover:text-white md:inline">
            Features
          </a>
          <a href="#how" className="hidden rounded-full px-3 py-1.5 text-white/70 transition-colors hover:text-white md:inline">
            How it works
          </a>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="hidden rounded-full px-3 py-1.5 text-white/70 transition-colors hover:text-white sm:inline">
            GitHub
          </a>
          <Link href="/console" className="pill-light !py-1.5">
            Open console <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </nav>
    </header>
  );
}

function Hero() {
  return (
    <section className="grain relative flex min-h-[100svh] flex-col items-center overflow-hidden">
      {/* Looping video (public/landing/hero.mp4); the still photo is its poster and the fallback */}
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(120%_70%_at_50%_100%,#1a1418_0%,#0b0a0c_45%,#000_75%)]" />
      {/* The meadow sits in the lower part of the hero so the headline reads against black sky */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-[74%]">
        <Image src="/landing/hero.webp" alt="" fill priority sizes="100vw" className="object-cover object-top" />
        <video
          className="absolute inset-0 h-full w-full object-cover object-top motion-reduce:hidden"
          src="/landing/hero.mp4"
          poster="/landing/hero.webp"
          autoPlay
          muted
          loop
          playsInline
          disablePictureInPicture
          preload="auto"
        />
        <div className="absolute inset-x-0 top-0 h-[45%] bg-gradient-to-b from-black via-black/60 to-transparent" />
        {/* Corner vignette: covers the generator watermark (bottom-right of the clip) at every aspect ratio */}
        {/* (On narrow screens object-cover already crops that corner away.) */}
        <div className="absolute inset-0 hidden bg-[radial-gradient(26%_34%_at_97%_94%,#000_48%,rgba(0,0,0,0.75)_68%,transparent_100%)] md:block" />
      </div>
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-black" />

      <div className="relative z-10 mx-auto flex w-full max-w-[1180px] flex-1 flex-col items-center px-5 pb-16 pt-[17vh] text-center [text-shadow:0_2px_24px_rgba(0,0,0,0.85)]">
        <span className="eyebrow rise items-stretch overflow-hidden !py-0 !pl-0 normal-case tracking-normal">
          <span className="mr-2.5 flex items-center rounded-full bg-white px-2.5 text-[10px] font-semibold uppercase leading-none tracking-wider text-black">Live</span>
          <span className="py-[5px]">Autonomous red-teaming for AI agents</span>
        </span>
        <SplitWords
          as="h1"
          text="Break your agent before anyone else does"
          delay={180}
          stagger={85}
          className="mt-6 block max-w-[16ch] font-display text-[clamp(44px,8.2vw,104px)] italic leading-[0.95] tracking-[-0.02em]"
        />
        <p className="rise mt-6 max-w-[54ch] text-[15px] leading-[1.6] text-white/70 [animation-delay:820ms]">
          A swarm of attacker agents probes your LLM endpoint, a judge grades every exchange, and an auto-patcher writes the fix. Then
          GuardRail Live replays every exploit to prove the fix holds.
        </p>
        <div className="rise mt-8 flex flex-wrap items-center justify-center gap-3 [animation-delay:980ms]">
          <Link href="/console" className="pill-light px-5 py-2.5">
            Launch red-team swarm <ArrowRight className="h-4 w-4" />
          </Link>
          <a href="#how" className="pill-dark px-5 py-2.5">
            See how it works
          </a>
        </div>
      </div>
    </section>
  );
}

function Providers() {
  const row = [...PROVIDERS, ...PROVIDERS];
  return (
    <section className="relative border-y border-white/[0.06] bg-black py-8">
      <Reveal as="p" className="text-center text-[11px] font-medium uppercase tracking-[0.16em] text-white/45">
        Works with any OpenAI-compatible endpoint
      </Reveal>
      <div className="relative mt-5 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)]">
        <div className="marquee flex w-max gap-14 py-1 pr-14">
          {row.map((p, i) => (
            <span key={i} className="whitespace-nowrap font-display text-[28px] italic leading-[1.35] text-white/80" aria-hidden={i >= PROVIDERS.length}>
              {p}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="features" className="relative mx-auto max-w-[1180px] scroll-mt-24 px-5 pb-10 pt-28">
      <div className="text-center">
        <Reveal as="span" className="eyebrow">
          Capabilities
        </Reveal>
        <SplitWords
          as="h2"
          text="Pro-grade red-teaming. Zero setup."
          delay={120}
          className="mx-auto mt-5 block max-w-[24ch] text-balance font-display text-[clamp(36px,5.4vw,64px)] italic leading-[1] tracking-[-0.015em]"
        />
      </div>

      <div className="mt-24 space-y-28">
        <FeatureRow
          title="Designed to break. Built to report."
          body="Three attacker agents with different playbooks hit your endpoint in parallel: an injection specialist, a social engineer and an edge-case fuzzer. Each one reads the judge's reasoning and mutates its next turn."
          cta="Watch a live run"
          visual={<SwarmVisual />}
        />
        <FeatureRow
          reverse
          title="It gets safer. Automatically."
          body="Every critical and high finding feeds the auto-patcher. You get a hardened system prompt plus guardrail middleware in TypeScript and Python, ready to paste into your stack."
          cta="See the patch"
          visual={<PatchDiffVisual />}
        />
        <FeatureRow
          title="Proof, not promises."
          body="The verifier replays the exact exploits that worked and re-scores the patched target. The before and after score, per-vector exposure and full trace stream live, and export as a Markdown report."
          cta="Read the report"
          visual={<ScoreVisual />}
        />
      </div>
    </section>
  );
}

function FeatureRow({
  title,
  body,
  cta,
  visual,
  reverse,
}: {
  title: string;
  body: string;
  cta: string;
  visual: React.ReactNode;
  reverse?: boolean;
}) {
  return (
    <div
      className={`grid items-center gap-10 md:gap-16 ${reverse ? "md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]" : "md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"}`}
    >
      <div className={reverse ? "md:order-2" : ""}>
        <SplitWords
          as="h3"
          text={title}
          className="block max-w-[16ch] font-display text-[clamp(30px,3.6vw,44px)] italic leading-[1.02] tracking-[-0.01em]"
        />
        <Reveal as="p" delay={350} className="mt-4 max-w-[46ch] text-[15px] leading-[1.65] text-white/60">
          {body}
        </Reveal>
        <Reveal delay={500} className="mt-7">
          <Link href="/console" className="pill-light !text-[12.5px]">
            {cta} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Reveal>
      </div>
      <Reveal delay={150} className={reverse ? "md:order-1" : ""}>
        {visual}
      </Reveal>
    </div>
  );
}

function HowItWorks() {
  return (
    <section id="how" className="relative mx-auto max-w-[1180px] scroll-mt-24 px-5 py-28">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <Reveal as="span" className="eyebrow">
            How it works
          </Reveal>
          <SplitWords
            as="h2"
            text="One closed loop, five steps."
            delay={120}
            className="mt-5 block max-w-[16ch] font-display text-[clamp(34px,4.6vw,56px)] italic leading-[1] tracking-[-0.015em]"
          />
        </div>
        <Reveal as="p" delay={400} className="max-w-[40ch] text-[15px] leading-[1.6] text-white/55">
          Everything streams to a single-screen command center over Server-Sent Events, so you watch the attack happen instead of reading
          about it afterwards.
        </Reveal>
      </div>
      <ol className="mt-14 grid gap-px overflow-hidden rounded-[20px] border border-white/[0.08] bg-white/[0.08] sm:grid-cols-2 lg:grid-cols-5">
        {STEPS.map((s, i) => (
          <li key={s.n} className="bg-black transition-colors hover:bg-[#0b0b0d]">
            <Reveal delay={i * 110} className="h-full p-6">
              <span className="font-mono text-[11px] text-white/40">{s.n}</span>
              <h3 className="mt-6 font-display text-[26px] italic leading-none">{s.title}</h3>
              <p className="mt-3 text-[13px] leading-[1.6] text-white/55">{s.body}</p>
            </Reveal>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Finale() {
  return (
    <section className="grain relative overflow-hidden">
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(90%_60%_at_50%_100%,#1b1c22_0%,#08080a_50%,#000_80%)]" />
      <Image src="/landing/finale.webp" alt="" fill sizes="100vw" className="object-cover object-bottom" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-black via-black/30 to-black/70" />
      <div className="relative mx-auto flex max-w-[1180px] flex-col items-center px-5 pb-44 pt-40 text-center">
        <SplitWords
          as="h2"
          text="You ship it. We break it."
          stagger={95}
          className="block max-w-[14ch] font-display text-[clamp(44px,7vw,92px)] italic leading-[0.95] tracking-[-0.02em]"
        />
        <Reveal as="p" delay={600} className="mt-6 max-w-[46ch] text-[15px] leading-[1.6] text-white/65">
          Point the swarm at your endpoint or try the built-in vulnerable FinTech bot. A full audit runs in a few minutes.
        </Reveal>
        <Reveal delay={760} className="mt-9">
          <Link href="/console" className="pill-light px-5 py-2.5">
            Launch red-team swarm <ArrowRight className="h-4 w-4" />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-white/[0.06] bg-black">
      <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-[12.5px] text-white/45">
        <div className="flex items-center gap-2.5">
          <BrandMark className="h-6 w-6" />
          <span>GuardRail Live · Built for the Zyrelyx Global AI Hackathon · MIT licensed</span>
        </div>
        <a href={REPO_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 transition-colors hover:text-white">
          <Github className="h-4 w-4" /> Source on GitHub
        </a>
      </div>
    </footer>
  );
}
