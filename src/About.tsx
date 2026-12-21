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

export function About({ open }: { open?: (url: string) => void }) {
  return (
    <div className="aboutSci">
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
            <img className="university" src={"./" + icon} alt="" />
          ) : (
            <>
              <img src={"./" + icon} width={17} height={17} alt="" />
              <span>{channel}</span>
            </>
          )}
        </a>
      ))}
    </div>
  );
}
