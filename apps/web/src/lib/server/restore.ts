import "server-only";
import { prisma } from "@tread/db";
import type { Transfer } from "@tread/core/transfer";
import { accountTransfer, RUNS_PER_PAGE } from "@/lib/accountTransfer";

/**
 * An account, read page by page for a phone to restore.
 *
 * Runs go oldest first, `RUNS_PER_PAGE` at a time, each page starting after
 * the last run of the one before (`after`, when it started). The first page,
 * asked for without `after`, also carries the routes, shoes, sessions, plan
 * and settings. `next` is where the following page starts, or null at the end.
 */
export async function accountPage(userId: string, after: number | null): Promise<{ transfer: Transfer; next: number | null }> {
  const rows = await prisma.outing.findMany({
    where: { userId, ...(after !== null ? { startedAt: { gt: new Date(after) } } : {}) },
    orderBy: { startedAt: "asc" },
    // One more than a page, to know whether another follows.
    take: RUNS_PER_PAGE + 1,
    include: { track: { select: { points: true } } },
  });
  const runs = rows.slice(0, RUNS_PER_PAGE);
  const next = rows.length > RUNS_PER_PAGE ? runs[runs.length - 1].startedAt.getTime() : null;

  const rest = after === null
    ? await Promise.all([
        prisma.route.findMany({ where: { userId, deletedAt: null }, orderBy: { createdAt: "asc" } }),
        prisma.shoe.findMany({ where: { userId } }),
        prisma.workout.findMany({ where: { userId } }),
        prisma.plan.findUnique({ where: { userId }, select: { data: true } }),
        prisma.preferences.findUnique({ where: { userId }, select: { settings: true } }),
      ]).then(([routes, shoes, workouts, plan, preferences]) => ({
        routes, shoes, workouts, plan: plan?.data ?? null, settings: preferences?.settings ?? {},
      }))
    : null;

  return { transfer: accountTransfer({ runs, rest }), next };
}
