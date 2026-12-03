import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requireUser } from "@/lib/session";
import { getT } from "@/i18n/server";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { guideSteps } from "@/components/guide/steps";
import { StartTourButton } from "@/components/guide/guide-tour";

export async function generateMetadata() {
  return { title: (await getT()).guide.title };
}

/** The whole guide on one page, for anyone to read again at any time. */
export default async function GuidePage() {
  const user = await requireUser();
  const t = await getT();
  const g = t.guide;
  const steps = guideSteps(user.role === "ADMIN");

  return (
    <>
      <PageHeader title={g.title} description={g.description} actions={<StartTourButton variant="gold" />} />

      <ol className="grid gap-4 md:grid-cols-2">
        {steps.map((step, i) => {
          const text = g.steps[step.key];
          const Icon = step.icon;
          return (
            <li key={step.key}>
              <Card className="h-full p-5">
                <div className="mb-3 flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-green-500 to-green-700 text-white">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-gold-600">{g.stepOf(i + 1, steps.length)}</p>
                    <h2 className="text-lg font-bold text-gray-900">{text.title}</h2>
                  </div>
                  {step.adminOnly && (
                    <span className="ml-auto rounded-full bg-gold-50 px-2.5 py-0.5 text-xs font-semibold text-gold-700 ring-1 ring-gold-200">
                      {g.adminOnly}
                    </span>
                  )}
                </div>
                <ul className="space-y-2">
                  {text.points.map((p, j) => (
                    <li key={j} className="flex gap-3 text-sm leading-relaxed text-gray-700">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-green-600" />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
                {step.href && (
                  <Link
                    href={step.href}
                    className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-green-700 hover:text-green-900"
                  >
                    {g.openPage} <ArrowRight className="h-4 w-4" />
                  </Link>
                )}
              </Card>
            </li>
          );
        })}
      </ol>
    </>
  );
}
