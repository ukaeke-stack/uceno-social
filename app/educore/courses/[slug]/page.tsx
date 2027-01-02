import Link from "next/link";
import { notFound } from "next/navigation";
import { findLearningCourse, listLearningCourses } from "@/lib/educore/catalog";
import LessonPlayer from "./lesson-player";
import AssessmentPlayer from "./assessment-player";

export function generateStaticParams() {
  return listLearningCourses().map((course) => ({ slug: course.slug }));
}

export default async function EducoreCoursePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const course = findLearningCourse(slug);
  if (!course) notFound();

  return (
    <main className="min-h-screen bg-[#f5f7fb] px-4 py-8 text-slate-900 sm:px-8">
      <article className="mx-auto max-w-4xl">
        <Link href="/educore" className="text-sm font-semibold text-slate-600 hover:text-slate-950">
          ← EDUCORE library
        </Link>

        <header className="mt-7 rounded-3xl bg-slate-950 px-6 py-8 text-white sm:px-10">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-300">{course.subject} / {course.category}</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{course.title}</h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">{course.summary}</p>
          <div className="mt-5 flex flex-wrap gap-2 text-xs text-slate-300">
            <span className="rounded-full bg-white/10 px-3 py-2">{course.stages.length} stages</span>
            <span className="rounded-full bg-white/10 px-3 py-2">{course.estimatedMinutes} minute preview</span>
            <span className="rounded-full bg-amber-400/15 px-3 py-2">Editorial review required</span>
          </div>
        </header>

        <section className="mt-7 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="font-bold text-amber-950">Regional context matters</h2>
          <p className="mt-2 text-sm leading-6 text-amber-900">{course.regionNote}</p>
        </section>

        <LessonPlayer stages={course.stages} />
        <AssessmentPlayer />

        <section className="mt-9" aria-labelledby="stages-heading">
          <h2 id="stages-heading" className="text-2xl font-bold">Learning sequence</h2>
          <ol className="mt-5 space-y-4">
            {course.stages.map((stage, index) => (
              <li key={stage.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex items-start gap-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cyan-100 text-sm font-bold text-cyan-950">{index + 1}</span>
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold">{stage.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{stage.purpose}</p>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl bg-slate-50 p-4">
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Learner activity</p>
                        <p className="mt-2 text-sm leading-6 text-slate-700">{stage.learnerAction}</p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-4">
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Evidence of learning</p>
                        <p className="mt-2 text-sm leading-6 text-slate-700">{stage.evidence}</p>
                      </div>
                    </div>
                    {stage.safetyNote ? (
                      <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-950">
                        <strong>Safety boundary:</strong> {stage.safetyNote}
                      </p>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <p className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 text-sm leading-6 text-slate-600">
          This is a structured course preview, not a field procedure. Content must be reviewed against
          credible, current regional sources before being promoted to approved instruction. Completing
          a simulation does not demonstrate competence to perform the task independently.
        </p>
      </article>
    </main>
  );
}
