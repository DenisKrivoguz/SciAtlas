function migrate(store) {
  const read = (k, f) => JSON.parse(store.getItem(k) || "null") ?? f;
  const user = read("user", {}),
    records = read("records", {});
  if (
    !Object.keys(user).length &&
    !Object.keys(records).length &&
    !store.getItem("country") &&
    !store.getItem("year")
  )
    return null;
  const year = read("year", new Date().getFullYear());
  const topics = (user.topics || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const range = {
    from: year + "-01-01",
    to: year + "-12-31",
    period: "custom",
  };
  return {
    welcome: false,
    profile: { name: user.name || "", country: "Россия" },
    orgs: user.org
      ? [{ id: "old-org", name: user.org, role: "", region: "" }]
      : [],
    primary: user.org ? "old-org" : "",
    settings: {
      engine: "",
      theme: "system",
      updates: user.auto === false ? "off" : "daily",
    },
    tags: { research: topics, current: [], future: [] },
    papers: [],
    contacts: [],
    history: [],
    results: {},
    suggestions: [],
    criteria: {
      events: { ...range, countries: [read("country", "RU")] },
      funds: { ...range, countries: ["RU"] },
    },
    entries: Object.entries(records).map(([id, x]) => ({
      ...x,
      id,
      read: true,
      title: x.title || "",
      countryCode: x.countryCode || "RU",
      star: !!x.star,
      application: x.draft
        ? {
            body: x.draft,
            stage: "Черновик",
            author: user.name || "",
            org: user.org || "",
            role: x.group === "funds" ? "Заявитель" : "Докладчик",
          }
        : undefined,
    })),
  };
}
module.exports = { migrate };
