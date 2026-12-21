import React from "react";
import { api } from "./model";
// https://commons.wikimedia.org/wiki/File:Russian_Railways_Logo.svg
import rail from "./rzd.svg?inline";

const cache = new Map<string, Promise<string>>();
function airline(code: string) {
  if (!cache.has(code)) {
    const request = api
      .photo("https://pics.avs.io/al_square/64/64/" + code + ".png")
      .then((data) => (data?.startsWith("data:image/") ? data : ""))
      .catch(() => "");
    cache.set(code, request);
  }
  return cache.get(code)!;
}

function Mark({ code, name }) {
  const [image, setImage] = React.useState("");
  React.useEffect(() => {
    if (code === "rail") return;
    let active = true;
    airline(code).then((data) => {
      if (active) setImage(data);
    });
    return () => {
      active = false;
    };
  }, [code]);
  return (
    <span
      className={"carrierMark" + (code === "rail" ? " railway" : "")}
      title={name}
    >
      {code === "rail" || image ? (
        <img alt={name} src={code === "rail" ? rail : image} />
      ) : (
        code
      )}
    </span>
  );
}

export function Carriers({ row }) {
  const marks = new Map<string, string>();
  for (const p of row.parts || [row]) {
    const name = p.carrier || p.title?.split(" · ")[1] || "";
    if (p.category === "Поезд" && /РЖД|ФПК|Russian Railways/i.test(name))
      marks.set("rail", name);
    if (p.category !== "Самолёт") continue;
    const code = p.number
      ?.trim()
      .match(/^([A-Z0-9]{2})[ -]?\d{1,4}[A-Z]?$/)?.[1];
    if (code && /[A-Z]/.test(code)) marks.set(code, name || code);
  }
  return marks.size ? (
    <span className="carrierMarks">
      {[...marks].map(([code, name]) => (
        <Mark key={code} code={code} name={name} />
      ))}
    </span>
  ) : null;
}
