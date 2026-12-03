import { describe, it, expect, beforeEach, vi } from "vitest";
import { createTestDb, seedBaseData } from "~/test/setup";
import * as schema from "~/db/schema";

let testDb: ReturnType<typeof createTestDb>;
let base: ReturnType<typeof seedBaseData>;

vi.mock("~/db", () => ({
  get db() {
    return testDb;
  },
}));

import { createPurchase, createTeamPurchase } from "./purchaseService";
import {
  getMonthlyRevenueForInstructor,
  getTotalRevenueForInstructor,
} from "./revenueService";

function createCourse(
  instructorId: number,
  slug: string,
  status: schema.CourseStatus = schema.CourseStatus.Published
) {
  return testDb
    .insert(schema.courses)
    .values({
      title: slug,
      slug,
      description: `Description for ${slug}`,
      instructorId,
      categoryId: base.category.id,
      status,
    })
    .returning()
    .get();
}

function createOtherInstructor() {
  return testDb
    .insert(schema.users)
    .values({
      name: "Other Instructor",
      email: "other@example.com",
      role: schema.UserRole.Instructor,
    })
    .returning()
    .get();
}

function createPurchaseAt(courseId: number, pricePaid: number, createdAt: string) {
  return testDb
    .insert(schema.purchases)
    .values({ userId: base.user.id, courseId, pricePaid, country: "US", createdAt })
    .returning()
    .get();
}

describe("revenueService", () => {
  beforeEach(() => {
    testDb = createTestDb();
    base = seedBaseData(testDb);
  });

  describe("getTotalRevenueForInstructor", () => {
    it("returns zero when the instructor has no purchases", () => {
      expect(getTotalRevenueForInstructor(base.instructor.id)).toBe(0);
    });

    it("counts a purchase of the instructor's own course", () => {
      createPurchase(base.user.id, base.course.id, 4999, "US");

      expect(getTotalRevenueForInstructor(base.instructor.id)).toBe(4999);
    });

    it("excludes purchases of other instructors' courses", () => {
      const otherInstructor = createOtherInstructor();
      const otherCourse = createCourse(otherInstructor.id, "other-course");

      createPurchase(base.user.id, base.course.id, 4999, "US");
      createPurchase(base.user.id, otherCourse.id, 7777, "US");

      expect(getTotalRevenueForInstructor(base.instructor.id)).toBe(4999);
      expect(getTotalRevenueForInstructor(otherInstructor.id)).toBe(7777);
    });

    it("sums several purchases across several courses", () => {
      const secondCourse = createCourse(base.instructor.id, "second-course");

      createPurchase(base.user.id, base.course.id, 4999, "US");
      createPurchase(base.instructor.id, base.course.id, 2500, "IN");
      createPurchase(base.user.id, secondCourse.id, 5999, "US");

      expect(getTotalRevenueForInstructor(base.instructor.id)).toBe(13498);
    });

    it("counts a team purchase at its full paid amount", () => {
      createTeamPurchase(base.user.id, base.course.id, 5999 * 5, "US", 5);

      expect(getTotalRevenueForInstructor(base.instructor.id)).toBe(29995);
    });

    it("includes purchases of draft and archived courses", () => {
      const draftCourse = createCourse(
        base.instructor.id,
        "draft-course",
        schema.CourseStatus.Draft
      );
      const archivedCourse = createCourse(
        base.instructor.id,
        "archived-course",
        schema.CourseStatus.Archived
      );

      createPurchase(base.user.id, base.course.id, 1000, "US");
      createPurchase(base.user.id, draftCourse.id, 2000, "US");
      createPurchase(base.user.id, archivedCourse.id, 3000, "US");

      expect(getTotalRevenueForInstructor(base.instructor.id)).toBe(6000);
    });
  });

  describe("getMonthlyRevenueForInstructor", () => {
    it("returns an empty list when the instructor has no purchases", () => {
      expect(getMonthlyRevenueForInstructor(base.instructor.id)).toEqual([]);
    });

    it("combines purchases in the same calendar month", () => {
      const secondCourse = createCourse(base.instructor.id, "second-course");

      createPurchaseAt(base.course.id, 4999, "2026-03-01T00:00:00.000Z");
      createPurchaseAt(secondCourse.id, 5999, "2026-03-31T23:59:59.000Z");

      expect(getMonthlyRevenueForInstructor(base.instructor.id)).toEqual([
        { month: "2026-03", amount: 10998 },
      ]);
    });

    it("returns months in chronological order", () => {
      createPurchaseAt(base.course.id, 300, "2026-05-10T12:00:00.000Z");
      createPurchaseAt(base.course.id, 100, "2026-02-10T12:00:00.000Z");
      createPurchaseAt(base.course.id, 200, "2026-04-10T12:00:00.000Z");

      expect(getMonthlyRevenueForInstructor(base.instructor.id)).toEqual([
        { month: "2026-02", amount: 100 },
        { month: "2026-04", amount: 200 },
        { month: "2026-05", amount: 300 },
      ]);
    });

    it("keeps months more than a year apart as separate months", () => {
      createPurchaseAt(base.course.id, 1000, "2026-01-15T12:00:00.000Z");
      createPurchaseAt(base.course.id, 2000, "2025-12-15T12:00:00.000Z");
      createPurchaseAt(base.course.id, 3000, "2025-01-15T12:00:00.000Z");

      expect(getMonthlyRevenueForInstructor(base.instructor.id)).toEqual([
        { month: "2025-01", amount: 3000 },
        { month: "2025-12", amount: 2000 },
        { month: "2026-01", amount: 1000 },
      ]);
    });

    it("excludes purchases of other instructors' courses", () => {
      const otherInstructor = createOtherInstructor();
      const otherCourse = createCourse(otherInstructor.id, "other-course");

      createPurchaseAt(base.course.id, 4999, "2026-03-10T12:00:00.000Z");
      createPurchaseAt(otherCourse.id, 7777, "2026-03-11T12:00:00.000Z");
      createPurchaseAt(otherCourse.id, 8888, "2026-04-11T12:00:00.000Z");

      expect(getMonthlyRevenueForInstructor(base.instructor.id)).toEqual([
        { month: "2026-03", amount: 4999 },
      ]);
    });

    it("counts a team purchase at its full paid amount", () => {
      createTeamPurchase(base.user.id, base.course.id, 5999 * 5, "US", 5);

      const monthly = getMonthlyRevenueForInstructor(base.instructor.id);

      expect(monthly).toHaveLength(1);
      expect(monthly[0].amount).toBe(29995);
    });
  });
});
