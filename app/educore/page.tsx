import Link from "next/link";
import { listLearningCourses } from "@/lib/educore/catalog";

export const metadata = {
  title: "EDUCORE Learning | UCENO",
  description: "Explore structured learning, practical processes and interactive study experiences with EDUCORE.",
};

export default function EducorePage() {
  const courses = listLearningCourses();

  return (
    <main className="min-h-screen bg-[#f5f7fb] px-4 py-8 text-slate-900 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/" className="text-sm font-semibold text-slate-600 hover:text-slate-950">
          ← Back to UCENO
        </Link>

        <header className="mt-8 rounded-3xl bg-slate-950 px-6 py-10 text-white sm:px-10">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-cyan-300">UCENO learning ecosystem</p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">EDUCORE</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300">
            Learn how knowledge becomes practice. Explore subjects, follow real-world processes,
            test decisions and build evidence of what you understand.
          </p>
          <div className="mt-6 flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full bg-white/10 px-3 py-2">Standard learning</span>
            <span className="rounded-full bg-white/10 px-3 py-2">Immersive-ready design</span>
            <span className="rounded-full bg-white/10 px-3 py-2">Process-based lessons</span>
          </div>
        </header>

        <section className="mt-10" aria-labelledby="learning-paths-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-cyan-800">Learning library</p>
              <h2 id="learning-paths-heading" className="mt-1 text-2xl font-bold">Start with a real-world process</h2>
            </div>
            <p className="text-sm text-slate-500">{courses.length} preview course</p>
          </div>

          <div className="mt-5 grid gap-5 md:grid-cols-2">
            {courses.map((course) => (
              <article key={course.id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="rounded-full bg-cyan-50 px-3 py-1 text-cyan-900">{course.subject}</span>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">{course.level}</span>
                </div>
                <h3 className="mt-4 text-xl font-bold">{course.title}</h3>
                <p className="mt-3 text-sm leading-6 text-slate-600">{course.summary}</p>
                <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-500">
                  <span>{course.stages.length} learning stages</span>
                  <span>{course.estimatedMinutes} min preview</span>
                  <span>Version {course.contentVersion}</span>
                </div>
                <Link
                  href={`/educore/courses/${course.slug}`}
                  className="mt-6 inline-flex rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-700"
                >
                  Explore course
                </Link>
              </article>
            ))}
          </div>
        </section>

        <p className="mt-8 text-xs leading-5 text-slate-500">
          Preview content is under editorial review. Practical simulations support learning but do not
          certify real-world competence or replace qualified supervision.
        </p>
      </div>
    </main>
  );
}
