"use client";

import { useMemo, useState } from "react";

type Question = {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
};

const questions: Question[] = [
  {
    prompt: "Before selecting a cassava field, what is the soundest first step?",
    options: [
      "Choose a fixed spacing used by every farm",
      "Assess soil, drainage, slope, access and local conditions",
      "Clear all vegetation immediately",
      "Buy fertiliser before inspecting the site",
    ],
    correctIndex: 1,
    explanation: "Site choice depends on several local conditions. A decision should record what is known and what still needs local assessment.",
  },
  {
    prompt: "Why should a learner check the identity and source of planting stems?",
    options: [
      "All cassava varieties perform identically",
      "Stem appearance alone proves disease-free status",
      "Variety and planting-material health affect crop outcomes",
      "The source is irrelevant once stems are cut",
    ],
    correctIndex: 2,
    explanation: "Variety, stem condition and provenance matter. Visual inspection alone cannot guarantee that planting material is healthy.",
  },
  {
    prompt: "A crop-monitoring log shows unusual leaf symptoms. What should the learner do?",
    options: [
      "Name a disease from the simulation and spray immediately",
      "Record observations and seek qualified local extension advice",
      "Ignore the symptoms until harvest",
      "Apply the strongest available pesticide",
    ],
    correctIndex: 1,
    explanation: "Observation is not diagnosis. Suspected pests or disease require locally appropriate expert guidance and safe product decisions.",
  },
  {
    prompt: "Which statement about planting layout is most accurate?",
    options: [
      "One spacing and mound design is correct everywhere",
      "Layout should follow the supplied local recommendation and field conditions",
      "Spacing never affects crop management",
      "A simulation can replace local agronomic advice",
    ],
    correctIndex: 1,
    explanation: "Spacing and landform choices depend on cultivar, soil, climate and local recommendations; avoid universal prescriptions.",
  },
  {
    prompt: "What must be considered before cassava is processed for food?",
    options: [
      "Only the selling price",
      "A validated process for reducing naturally occurring cyanogenic compounds",
      "Whether the roots look clean",
      "Whether the crop was harvested in the morning",
    ],
    correctIndex: 1,
    explanation: "Cassava contains naturally occurring cyanogenic compounds. Safe processing needs validated methods; this quiz is not a processing procedure.",
  },
];

export default function AssessmentPlayer() {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const score = useMemo(
    () => questions.reduce((total, question, index) => total + (answers[index] === question.correctIndex ? 1 : 0), 0),
    [answers],
  );
  const complete = Object.keys(answers).length === questions.length;

  return (
    <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7" aria-labelledby="assessment-heading">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-800">Knowledge check</p>
      <h2 id="assessment-heading" className="mt-1 text-2xl font-bold">Test your understanding</h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        Answer all five questions. Feedback explains the reasoning; this practice check is not a formal qualification.
      </p>

      <div className="mt-6 space-y-5">
        {questions.map((question, index) => {
          const selected = answers[index];
          const correct = selected === question.correctIndex;
          return (
            <fieldset key={question.prompt} className="rounded-2xl border border-slate-200 p-4 sm:p-5">
              <legend className="px-1 text-sm font-bold text-slate-900">{index + 1}. {question.prompt}</legend>
              <div className="mt-3 space-y-2">
                {question.options.map((option, optionIndex) => {
                  const isAnswer = submitted && optionIndex === question.correctIndex;
                  const isWrongSelection = submitted && selected === optionIndex && !correct;
                  return (
                    <label
                      key={option}
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm leading-6 ${isAnswer ? "border-emerald-300 bg-emerald-50" : isWrongSelection ? "border-rose-300 bg-rose-50" : "border-slate-200 hover:bg-slate-50"}`}
                    >
                      <input
                        type="radio"
                        name={`educore-question-${index}`}
                        value={optionIndex}
                        checked={selected === optionIndex}
                        disabled={submitted}
                        onChange={() => setAnswers((current) => ({ ...current, [index]: optionIndex }))}
                        className="mt-1"
                      />
                      <span>{option}</span>
                    </label>
                  );
                })}
              </div>
              {submitted ? (
                <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm leading-6 text-slate-700">
                  <strong>{correct ? "Correct." : "Review this answer."}</strong> {question.explanation}
                </p>
              ) : null}
            </fieldset>
          );
        })}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {!submitted ? (
          <button
            type="button"
            disabled={!complete}
            onClick={() => setSubmitted(true)}
            className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            Submit answers
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => { setAnswers({}); setSubmitted(false); }}
              className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white"
            >
              Try again
            </button>
            <p className="text-sm font-semibold text-slate-700" aria-live="polite">
              Practice score: {score} / {questions.length} ({Math.round((score / questions.length) * 100)}%)
            </p>
          </>
        )}
        <span className="text-xs text-slate-500">{Object.keys(answers).length} of {questions.length} answered</span>
      </div>
      {submitted ? (
        <p className="mt-4 text-xs leading-5 text-slate-500">
          Your answers are held in this page session only. No permanent learner record or credential is created.
        </p>
      ) : null}
    </section>
  );
}
