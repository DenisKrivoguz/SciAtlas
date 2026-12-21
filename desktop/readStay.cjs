// Runs in the provider's page, never in the app renderer. Only visible listing data.
(() => {
  const clean = (v) => (v || "").replace(/\s+/g, " ").trim().slice(0, 240);
  const items = [];
  if (location.hostname === "ostrovok.ru") {
    for (const c of document.querySelectorAll(
      '[data-testid="serp-hotelcard"]',
    )) {
      const field = (k) =>
        c.querySelector('[data-testid="hotel-card-' + k + '"]');
      const name = field("name"),
        price = field("price-value");
      if (!name || !price) continue;
      const gallery = Array.from(
        document.querySelectorAll('[data-testid="hotel-card-gallery-link"]'),
      ).find((a) => a.pathname === name.pathname);
      items.push({
        title: clean(name.textContent),
        url: name.href,
        detail: clean(field("distance-address")?.textContent),
        rate: clean(price.textContent),
        terms: clean(field("rate-description")?.textContent),
        image: gallery?.querySelector("img")?.src,
      });
    }
  } else if (
    location.hostname === "www.ozon.ru" ||
    location.hostname === "travel.yandex.ru"
  ) {
    const oz = location.hostname === "www.ozon.ru",
      seen = new Set();
    const prefix = oz ? "/travel/hotels/product/" : location.pathname;
    for (const link of document.querySelectorAll("a[href]")) {
      if (
        !link.pathname.startsWith(prefix) ||
        seen.has(link.pathname) ||
        link.hostname !== location.hostname ||
        link.pathname === location.pathname
      )
        continue;
      let c = link;
      for (let i = 0; c && i < 10; i++, c = c.parentElement) {
        const visible = c.innerText || "";
        if (visible.length > 1550) break;
        const m = visible.match(/от\s+([\d\s]+₽)/i);
        if (!m) continue;
        const img = c.querySelector("img[alt]");
        const name = clean(c.querySelector("h2,h3")?.textContent || img?.alt);
        if (!name || !clean(visible).includes(name)) continue;
        if (!oz && !/1\s+ночь(?!\S)/i.test(visible)) continue;
        if (oz && !/Цена за 1 ночь/.test(document.body.innerText)) continue;
        if (
          [...c.querySelectorAll("a[href]")].some(
            (a) =>
              a.pathname.startsWith(prefix) && a.pathname !== link.pathname,
          )
        )
          break;
        items.push({
          title: name,
          rate: clean(m[1]),
          url: link.href,
          image: img?.src,
        });
        seen.add(link.pathname);
        break;
      }
      if (items.length >= 12) break;
    }
  }
  return JSON.stringify(items.slice(0, 25));
})();
