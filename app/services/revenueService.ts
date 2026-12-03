import { eq, sql } from "drizzle-orm";
import { db } from "~/db";
import { courses, purchases } from "~/db/schema";

// ─── Revenue Service ───
// Gross revenue for instructors, computed from purchase records.
// Uses positional parameters (project convention). Amounts are integer minor units.

/**
 * Sum of the price paid on every purchase of every course the instructor
 * owns, in any course status. Returns 0 when there are no purchases.
 */
export function getTotalRevenueForInstructor(instructorId: number): number {
  const row = db
    .select({ total: sql<number>`coalesce(sum(${purchases.pricePaid}), 0)` })
    .from(purchases)
    .innerJoin(courses, eq(purchases.courseId, courses.id))
    .where(eq(courses.instructorId, instructorId))
    .get();

  return row?.total ?? 0;
}

/** Revenue for one calendar month (UTC). `month` is "YYYY-MM". */
export type MonthlyRevenue = { month: string; amount: number };

/**
 * Revenue per calendar month (UTC), all time, oldest month first. Same revenue
 * rules as the total. Months with no sales are not returned.
 */
export function getMonthlyRevenueForInstructor(
  instructorId: number
): MonthlyRevenue[] {
  const month = sql<string>`substr(${purchases.createdAt}, 1, 7)`;

  return db
    .select({
      month,
      amount: sql<number>`sum(${purchases.pricePaid})`,
    })
    .from(purchases)
    .innerJoin(courses, eq(purchases.courseId, courses.id))
    .where(eq(courses.instructorId, instructorId))
    .groupBy(month)
    .orderBy(month)
    .all();
}
