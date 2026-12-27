import assert from "node:assert/strict";
import test from "node:test";
import { careerDemo, graduationDemo } from "./home-demos";

test("the homepage graduation example stays meaningful in every season", () => {
  for (const month of ["01", "03", "06", "07", "09", "12"]) {
    const demo = graduationDemo(new Date(`2027-${month}-15T00:00:00Z`)), of = (code: string) => demo.courses.find(course => course.code === code)!;
    assert.ok(of("CS320").delay > 0, month);
    assert.deepEqual(of("CS201").chain, ["CS201", "CS320", "CS499"]);
    assert.equal(of("CS330").delay, 0);
    assert.equal(of("CS330").end, demo.end);
  }
});

test("the homepage career example shows proven skills and real gaps", () => {
  const demo = careerDemo();
  assert.ok(demo.have.some(topic => topic.proven) && demo.have.some(topic => !topic.proven));
  assert.ok(demo.missing.length >= 2 && demo.done > 0 && demo.done < demo.total);
});
