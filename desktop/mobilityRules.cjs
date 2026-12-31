const { eligible } = require("./audience.cjs");
const types = {
  Стажировки: /стажиров|internship|trainee/i,
  "Принимающие лаборатории": /лаборатор|laborator|host lab/i,
  "Научные школы": /школ|summer school|winter school/i,
  Экспедиции: /экспедиц|expedition|field school/i,
  "Академические обмены": /обмен|мобильност|academic mobility|exchange/i,
  Стипендии: /стипенди|scholarship|fellowship/i,
};
function fitsMobility(x, input) {
  const match = types[input.type];
  if (match && !match.test([x.kind, x.title].join(" "))) return false;
  if (input.countries?.length && !input.countries.includes(x.countryCode))
    return false;
  if (
    input.audience &&
    !eligible(x, input.audience) &&
    !/выпускник/i.test(x.eligibility || "")
  )
    return false;
  if (
    input.q?.trim() &&
    ![x.title, x.kind, x.city, x.place, x.terms, x.host, x.theme, x.evidence]
      .join(" ")
      .toLowerCase()
      .includes(input.q.trim().toLowerCase())
  )
    return false;
  if (x.deadline && input.from && x.deadline < input.from) return false;
  const when = x.start || x.deadline;
  if (input.datedOnly && !x.deadline) return false;
  return !when
    ? input.datedOnly !== true
    : (!input.from || (x.end || when) >= input.from) &&
        (!input.to || when <= input.to);
}
module.exports = { types, fitsMobility };
