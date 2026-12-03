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
import { getTotalRevenueForInstructor } from "./revenueService";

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
      const otherInstructor = testDb
        .insert(schema.users)
        .values({
          name: "Other Instructor",
          email: "other@example.com",
          role: schema.UserRole.Instructor,
        })
        .returning()
        .get();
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
});
