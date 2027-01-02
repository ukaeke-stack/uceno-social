export type LearningMode = "standard" | "immersive";
export type ReviewStatus = "editorial-review-required" | "approved";

export type ProcessStage = {
  id: string;
  title: string;
  purpose: string;
  learnerAction: string;
  evidence: string;
  safetyNote?: string;
};

export type LearningCourse = {
  id: string;
  slug: string;
  title: string;
  subject: string;
  category: string;
  level: string;
  summary: string;
  estimatedMinutes: number;
  modes: LearningMode[];
  reviewStatus: ReviewStatus;
  contentVersion: number;
  regionNote: string;
  stages: ProcessStage[];
};

const courses: LearningCourse[] = [
  {
    id: "course-cassava-cultivation-intro",
    slug: "cassava-cultivation-from-field-to-harvest",
    title: "Cassava cultivation: from field selection to harvest",
    subject: "Agriculture",
    category: "Crop production",
    level: "Foundation",
    summary:
      "Explore the decisions and stages involved in planning a cassava crop, preparing a field, selecting planting material, managing growth and planning harvest.",
    estimatedMinutes: 35,
    modes: ["standard", "immersive"],
    reviewStatus: "editorial-review-required",
    contentVersion: 1,
    regionNote:
      "This is a learning outline, not a universal farm prescription. Suitable varieties, planting dates, spacing, land preparation and crop-care practices depend on local climate, soil, cultivar and extension guidance.",
    stages: [
      {
        id: "site-selection",
        title: "Choose and assess a site",
        purpose: "Understand how soil, drainage, slope, access and local conditions affect site suitability.",
        learnerAction: "Compare two fictional field profiles and identify the information still needed before choosing.",
        evidence: "A reasoned site-choice note that identifies at least one uncertainty.",
      },
      {
        id: "land-preparation",
        title: "Plan land preparation",
        purpose: "Distinguish site clearing, residue management and soil preparation while considering erosion and soil health.",
        learnerAction: "Arrange a locally appropriate preparation sequence and flag practices that could damage soil or habitats.",
        evidence: "A preparation plan with a soil-conservation consideration.",
        safetyNote: "Real clearing, machinery and chemical use require locally approved methods, suitable equipment and competent supervision.",
      },
      {
        id: "planting-material",
        title: "Select planting material",
        purpose: "Recognise why variety choice, stem health and planting-material provenance matter.",
        learnerAction: "Inspect illustrated sample records and reject material with incomplete identity or visible warning signs.",
        evidence: "A selection checklist and explanation of the limits of visual inspection.",
      },
      {
        id: "planting-layout",
        title: "Plan the planting layout",
        purpose: "Understand that spacing, ridges or mounds are context-dependent choices rather than fixed universal rules.",
        learnerAction: "Choose a layout for a simulated field using supplied local extension recommendations.",
        evidence: "A field-layout sketch that cites the supplied recommendation.",
      },
      {
        id: "crop-management",
        title: "Manage the growing crop",
        purpose: "Track weeds, soil moisture, nutrients, pests and disease using observation and locally relevant guidance.",
        learnerAction: "Review a simulated crop-monitoring log and decide which observations require expert advice.",
        evidence: "A monitoring record separating observation from diagnosis.",
        safetyNote: "Do not diagnose crop disease or apply pesticides from this simulation alone; consult qualified local extension support and product labels.",
      },
      {
        id: "harvest-planning",
        title: "Plan harvest and post-harvest handling",
        purpose: "Connect harvest readiness, labour, transport, handling and intended use.",
        learnerAction: "Build a harvest plan from a fictional farm scenario and identify spoilage and handling risks.",
        evidence: "A harvest and handling plan with named assumptions.",
      },
      {
        id: "processing-and-economics",
        title: "Explore processing and farm economics",
        purpose: "Trace how intended products, safe processing, costs, losses and market access affect farm decisions.",
        learnerAction: "Compare two fictional value-chain options using supplied costs and identify missing data.",
        evidence: "A simple cost-and-revenue comparison with assumptions shown.",
        safetyNote: "Cassava processing requires validated methods for reducing naturally occurring cyanogenic compounds. This outline is not a food-processing safety procedure.",
      },
    ],
  },
];

export function listLearningCourses(): LearningCourse[] {
  return courses.map((course) => ({
    ...course,
    modes: [...course.modes],
    stages: course.stages.map((stage) => ({ ...stage })),
  }));
}

export function findLearningCourse(slug: string): LearningCourse | undefined {
  const course = courses.find((item) => item.slug === slug);
  return course
    ? { ...course, modes: [...course.modes], stages: course.stages.map((stage) => ({ ...stage })) }
    : undefined;
}
