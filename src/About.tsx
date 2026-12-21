import React from "react";

const channel = "@d_krivoguz";
const links = [
  { title: "ЮФУ", url: "https://sfedu.ru/", icon: "sfedu.png" },
  {
    title: "Telegram",
    url: "https://t.me/" + channel.slice(1),
    icon: "telegram.svg",
  },
];

export function About({
  open,
  profileLabel,
}: {
  open?: (url: string) => void;
  profileLabel: string;
}) {
  return (
    <section className="aboutSci" aria-label="О приложении">
      {links.map(({ title, url, icon }) => (
        <a
          key={url}
          href={url}
          aria-label={title === "Telegram" ? channel + " · Telegram" : title}
          title={title === "ЮФУ" ? "Южный федеральный университет" : channel}
          onClick={(event) => {
            if (open) {
              event.preventDefault();
              open(url);
            }
          }}
        >
          {icon === "sfedu.png" ? (
            <div
              className="brandWidth"
              data-label={profileLabel}
              aria-hidden="true"
            >
              <img className="university" src={"./" + icon} alt="" />
            </div>
          ) : (
            <>
              <img src={"./" + icon} width={17} height={17} alt="" />
              <span>{channel}</span>
            </>
          )}
        </a>
      ))}
    </section>
  );
}
