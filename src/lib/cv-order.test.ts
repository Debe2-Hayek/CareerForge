import assert from "node:assert/strict";
import { test } from "node:test";
import { cvOrder } from "./cv-order";

const now = new Date("2027-01-02");
const job = (title: string, ...bullets: string[]) => ({ company: "X", title, period: "", bullets });
const degree = (period: string) => ({ school: "LU", degree: "BS", period });
const order = (experience: ReturnType<typeof job>[], period: string) => cvOrder({ experience, education: [degree(period)] }, now).slice(0, 4).join(" ");

test("a student starts with the degree and skills", () => {
  assert.equal(order([job("Backend Intern", "Built an API.")], "Sep 2024 – Present"), "education skills experience projects");
  assert.equal(order([], "2024 - 2027"), "education skills experience projects");
  // A working student is still a student first.
  assert.equal(order([job("Junior Web Developer")], "2024 - 2028"), "education skills experience projects");
});
test("work from another field stands below the projects", () => {
  assert.equal(order([job("Cashier", "Kept the accounts in Excel.")], "2024 - 2027"), "education skills projects experience");
  // The same kind of job counts when it shows a skill of the field.
  assert.equal(order([job("Cashier", "Wrote a Python script for the stock list.")], "2024 - 2027"), "education skills experience projects");
});
test("after real work in the field, work comes before the degree", () => {
  assert.equal(order([job("Backend Developer")], "2018 - 2022"), "skills experience projects education");
  assert.equal(order([job("Software Engineering Intern")], "2018 - 2022"), "education skills experience projects");
});
