const { test } = require("node:test");
const assert = require("node:assert/strict");
const { planArrival } = require("../desktop/travel.cjs");
const { submissionDate, fitsSubmission } = require("../src/submission.ts");
const { params, updatePlan } = require("../src/tripPlan.ts");
const input = {
  depart: "2027-03-19",
  back: "2027-03-21",
  train: true,
  plane: true,
  arriveBefore: "2027-03-19",
};
const today = "2027-03-14";
const row = (date, arrival) => ({
  date,
  leg: "out",
  arrival: arrival + "T11:10:00+08:00",
  title: "A",
  times: "12:20",
});
test("Earlier outbound only, original date, return and accommodation preserved", async () => {
  const original = [
      row(input.depart, "2027-03-21"),
      { leg: "back" },
      { leg: "hotel" },
    ],
    calls = [];
  const rows = await planArrival(
    input,
    today,
    new AbortController().signal,
    async (d, earlier) => {
      calls.push([d, earlier]);
      return earlier
        ? [row(d, "2027-03-18"), row(d, "2027-03-19"), { leg: "hotel" }]
        : original;
    },
  );
  assert.deepEqual(calls, [
    [input.depart, false],
    ["2027-03-16", true],
  ]);
  assert.deepEqual(rows, [row("2027-03-16", "2027-03-18"), ...original]);
  assert.equal(updatePlan(null, "key", rows).options.length, 4);
});
test("No early retry for timely, fixed-date or past journeys", async () => {
  for (const [q, now, r] of [
    [
      { ...input, depart: "2027-03-17" },
      today,
      [row("2027-03-17", "2027-03-18")],
    ],
    [{ ...input, arriveBefore: undefined }, today, []],
    [input, input.depart, []],
  ]) {
    let calls = 0;
    await planArrival(q, now, new AbortController().signal, async () => {
      calls++;
      return r;
    });
    assert.equal(calls, 1);
  }
});
test("Missing outbound and failed earlier date keep the return and try another day", async () => {
  let calls = 0;
  const back = { leg: "back" };
  const rows = await planArrival(
    input,
    today,
    new AbortController().signal,
    async (d) => {
      calls++;
      if (calls === 1) return [back];
      if (calls === 2) throw Error();
      return [row(d, "2027-03-18")];
    },
  );
  assert.equal(calls, 3);
  assert.equal(rows[0].date, "2027-03-17");
  assert.equal(rows[1], back);
});
test("Submission cutoff considers the abstract before registration and full paper", () => {
  const x = {
    deadline: "2027-05-01",
    deadlineLabel: "Регистрация",
    dates: [{ date: "2027-03-12", label: "Тезисы" }],
    paperDue: "2027-04-04",
  };
  assert.equal(submissionDate(x), "2027-03-12");
  assert.ok(fitsSubmission(x, "closed", today));
  assert.ok(!fitsSubmission(x, "active", today));
  assert.ok(fitsSubmission(x, "all", today));
  assert.ok(fitsSubmission({ deadline: today }, "open", today));
  for (const item of [
    {},
    { deadline: "2027-02-31" },
    { deadline: "2027-03-02", deadlineLabel: "Оплата взноса" },
  ]) {
    assert.ok(fitsSubmission(item, "active", today));
    assert.ok(fitsSubmission(item, "unknown", today));
    assert.ok(!fitsSubmission(item, "open", today));
  }
});
test("Departure preference invalidates the plan without changing the city or dates", () => {
  const a = {
    from: "Казань",
    to: "Санкт-Петербург",
    depart: input.depart,
    back: input.back,
  };
  assert.deepEqual(params({ ...a, fixedDeparture: true }), {
    ...params(a),
    fixedDeparture: true,
  });
});
test("A timely flight must not prevent an earlier train being found", async () => {
  const original = [
    { ...row(input.depart, "2027-03-19"), category: "Самолёт" },
    { ...row(input.depart, "2027-03-20"), category: "Поезд" },
  ];
  const result = await planArrival(
    input,
    today,
    new AbortController().signal,
    async (d, early, modes) => {
      if (!early) return original;
      if (d === "2027-03-18")
        return [{ ...row(d, "2027-03-18"), category: "Самолёт" }];
      assert.equal(modes.plane, false);
      return [{ ...row(d, "2027-03-18"), category: "Поезд" }];
    },
  );
  assert.deepEqual(
    result.map((o) => o.date),
    ["2027-03-18", "2027-03-17", input.depart, input.depart],
  );
});
