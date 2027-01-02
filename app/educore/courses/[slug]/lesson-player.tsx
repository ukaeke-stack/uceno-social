"use client";

import { useMemo, useState } from "react";
import type { ProcessStage } from "@/lib/educore/catalog";

type Props = { stages: ProcessStage[] };

export default function LessonPlayer({ stages }: Props) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [completed, setCompleted] = useState<string[]>([]);
  const activeStage = stages[activeIndex];
  const progress = useMemo(
    () => stages.length === 0 ? 0 : Math.round((completed.length / stages.length) * 100),
    [completed.length, stages.length],
  );

  if (!activeStage) return null;

  const isComplete = completed.includes(activeStage.id);
  const markComplete = () => {
    setCompleted((current) =>
      current.includes(activeStage.id) ? current : [...current, activeStage.id],
    );
  };

  return (
    <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7" aria-labelledby="lesson-player-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-800">Interactive lesson</p>
          <h2 id="lesson-player-heading" className="mt-1 text-2xl font-bold">Work through each stage</h2>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700">
          {completed.length} of {stages.length} reviewed
        </span>
      </div>

      <div className="mt-5" aria-label={`Learning progress: ${progress}%`}>
        <div className="mb-2 flex justify-between text-xs font-semibold text-slate-500">
          <span>Session progress</span><span>{progress}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-cyan-700 transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        {stages.map((stage, index) => {
          const done = completed.includes(stage.id);
          const selected = index === activeIndex;
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => setActiveIndex(index)}
              aria-current={selected ? "step" : undefined}
              className={`flex items-center gap-3 rounded-xl border p-3 text-left text-sm transition ${selected ? "border-cyan-700 bg-cyan-50" : "border-slate-200 bg-white hover:bg-slate-50"}`}
            >
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${done ? "bg-emerald-100 text-emerald-900" : "bg-slate-100 text-slate-700"}`}>
                {done ? "✓" : index + 1}
              </span>
              <span className="font-semibold text-slate-800">{stage.title}</span>
            </button>
          );
        })}
      </div>

      <article className="mt-6 rounded-2xl bg-slate-50 p-5 sm:p-6" aria-live="polite">
        <p className="text-xs font-bold uppercase tracking-wide text-cyan-800">Stage {activeIndex + 1} of {stages.length}</p>
        <h3 className="mt-2 text-xl font-bold">{activeStage.title}</h3>
        <p className="mt-3 text-sm leading-6 text-slate-700">{activeStage.purpose}</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-white p-4">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Try this activity</h4>
            <p className="mt-2 text-sm leading-6 text-slate-700">{activeStage.learnerAction}</p>
          </div>
          <div className="rounded-xl bg-white p-4">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Learning evidence to produce</h4>
            <p className="mt-2 text-sm leading-6 text-slate-700">{activeStage.evidence}</p>
          </div>
        </div>
        {activeStage.safetyNote ? (
          <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
            <strong>Safety boundary:</strong> {activeStage.safetyNote}
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={markComplete}
            disabled={isComplete}
            className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-default disabled:bg-emerald-800"
          >
            {isComplete ? "Stage reviewed" : "Mark stage reviewed"}
          </button>
          <span className="text-xs text-slate-500">
            {isComplete ? "Recorded in this browser session only." : "This is a personal session marker, not a verified assessment."}
          </span>
        </div>
      </article>

      <div className="mt-5 flex justify-between gap-3">
        <button
          type="button"
          onClick={() => setActiveIndex((index) => Math.max(0, index - 1))}
          disabled={activeIndex === 0}
          className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 disabled:opacity-40"
        >
          Previous stage
        </button>
        <button
          type="button"
          onClick={() => setActiveIndex((index) => Math.min(stages.length - 1, index + 1))}
          disabled={activeIndex === stages.length - 1}
          className="rounded-xl bg-cyan-800 px-4 py-3 text-sm font-semibold text-white hover:bg-cyan-700 disabled:opacity-40"
        >
          Next stage
        </button>
      </div>
      {progress === 100 ? (
        <p className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
          You have reviewed every stage in this session. This does not certify practical competence or save a permanent learning record.
        </p>
      ) : null}
    </section>
  );
}
