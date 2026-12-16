import React from "react";

const links = [
  {
    title: "Telegram",
    url: "https://t.me/d_krivoguz",
    icon: "telegram.svg",
  },
  { title: "ЮФУ", url: "https://sfedu.ru/", icon: "sfedu.png" },
];

export function About({ open }: { open?: (url: string) => void }) {
  return (
    <section className="aboutSci" aria-label="О приложении">
      <h3>О приложении</h3>
      <div>
        {links.map(({ title, url, icon }) => (
          <a
            key={url}
            href={url}
            aria-label={title}
            title={
              title === "ЮФУ" ? "Южный федеральный университет" : "@d_krivoguz"
            }
            onClick={(event) => {
              if (open) {
                event.preventDefault();
                open(url);
              }
            }}
          >
            <img
              className={icon === "sfedu.png" ? "university" : ""}
              src={"./" + icon}
              width={22}
              height={22}
              alt=""
            />
            {icon === "telegram.svg" && title}
          </a>
        ))}
      </div>
    </section>
  );
}
