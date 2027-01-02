import { NextResponse } from "next/server";
import { listLearningCourses } from "@/lib/educore/catalog";

export const runtime = "nodejs";

export async function GET() {
  const courses = listLearningCourses();
  return NextResponse.json(
    {
      courses,
      meta: {
        count: courses.length,
        contentVersion: 1,
        note: "Courses marked editorial-review-required are previews, not approved instructional guidance.",
      },
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    },
  );
}
