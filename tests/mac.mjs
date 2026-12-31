import { _electron as electron } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sci-test-"));
const errors = [];
async function launch() {
  const app = await electron.launch({
    executablePath: process.env.SCI_BINARY || undefined,
    args: process.env.SCI_BINARY ? ["--user-data-dir=" + dir] : ["."],
    env: { ...process.env, SCI_TEST_DIR: dir },
    timeout: 15000,
  });
  const p = await app.firstWindow();
  // The persistence assertions count only the fixtures, not live catalogues.
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("refreshEvents");
    ipcMain.handle("refreshEvents", () => []);
  });
  const actual = await app.evaluate(({ app }) => app.getPath("userData"));
  if (fs.realpathSync(actual) !== fs.realpathSync(dir)) {
    await app.close();
    throw Error("Incorrect test directory");
  }
  p.setDefaultTimeout(4600);
  p.on("pageerror", (err) => errors.push(err.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 250));
  });
  return { app, p };
}
let { app, p } = await launch();
const btn = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
const snap = async (name) => {
  await p.waitForTimeout(330);
  await p.screenshot({ path: name + ".png" });
};
const field = (name, v) => p.getByLabel(name, { exact: true }).first().fill(v);
try {
  await p.getByText("Добро пожаловать в SciQuest").waitFor();
  await snap("welcome");
  assert.equal(await p.evaluate(() => window.atlas.load()), null);
  await btn("Начать");
  await p.getByText("ChatGPT", { exact: true }).click();
  await btn("Продолжить");
  await btn("Заполнить вручную");
  await field("Фамилия, имя, отчество", "Тест Пётр Иванович");

  await p.getByPlaceholder("Организация").fill("Ростов");
  await p.getByRole("option", { name: /путей сообщения/ }).waitFor();
  await snap("universities");
  await p.getByPlaceholder("Организация").fill("РИНХ");
  await p
    .getByRole("option", { name: /экономический университет/ })
    .first()
    .click();
  await field("Регион проживания", "Регион 1");
  await p.getByPlaceholder("Организация").fill("Институт");
  await p.getByPlaceholder("Регион", { exact: true }).fill("Регион 2");
  await btn("Добавить организацию");
  await btn("Далее");
  await btn("Открыть SciQuest");
  await p.getByText("Здравствуйте, Пётр").waitFor();
  await snap("overview");
  await btn("Финансирование");
  await btn("Фильтры");
  await p
    .getByLabel("Формат", { exact: true })
    .selectOption("Студенческие конкурсы");
  assert.equal(
    await p
      .getByRole("button", { name: /Регион 2/ })
      .getAttribute("aria-pressed"),
    "true",
  );
  await btn("Регион 1");

  await snap("finance");
  await btn("Личный кабинет");
  await btn("О себе");
  assert.equal(
    await p.getByLabel("Страна", { exact: true }).inputValue(),
    "Россия",
  );
  await snap("about");
  await btn("Публикации");
  await p.locator("summary").click();
  await field(
    "Названия статей, по одному в строке",
    "Климат и почвы\nВторая работа\nКлимат и почвы",
  );
  await btn("Добавить в список");
  await p.getByText(/Мои работы · 2/).waitFor();
  await snap("papers");
  await p.getByPlaceholder("Поиск по названию").fill("вторая");
  assert.equal(await p.locator(".paperRow").count(), 1);
  await btn("Темы");
  await p.getByPlaceholder("Добавить тему").first().fill("Биогеография");
  await p.getByPlaceholder("Добавить тему").first().press("Enter");
  await btn("Конференции");
  await btn("Фильтры");
  await btn("Биогеография");
  await p.keyboard.press("Escape");
  assert.equal(await p.locator(".searchFilters").isVisible(), false);
  await p.keyboard.press("Meta+Shift+f");
  assert.equal(
    await p.getByText("Биогеография", { exact: true }).isVisible(),
    false,
  );
  await p.getByText("Почвоведение", { exact: true }).waitFor();
  await p.getByLabel("Добавить страну").fill("Кит");
  await p.getByLabel("Добавить страну").press("Enter");
  await p.getByLabel("Период").selectOption("year");
  await p.getByText(/Китай/).first().waitFor();
  await snap("event");
  for (const name of [
    "Индия",
    "Вьетнам",
    "Беларусь",
    "Индонезия",
    "Казахстан",
    "Узбекистан",
  ]) {
    const f = p.getByLabel("Добавить страну");
    await f.fill(name);
    await f.press("Enter");
  }
  await p.getByLabel("Добавить страну").focus();
  const bounds = await p.locator(".searchFilters").boundingBox();
  const menu = await p.locator(".searchFilters .countryOptions").boundingBox();
  assert.ok(
    menu.x >= bounds.x && menu.x + menu.width <= bounds.x + bounds.width,
  );
  await snap("country");
  for (const name of [
    "Индия",
    "Вьетнам",
    "Беларусь",
    "Индонезия",
    "Казахстан",
    "Узбекистан",
  ])
    await btn("Убрать " + name);

  await btn("Убрать Китай");
  await btn("Фильтры");
  assert.ok(!(await p.locator(".searchFilters").isVisible()));
  await p.keyboard.press("Meta+n");
  await field("Название", "Пробная конференция");
  await field("Город и площадка", "Москва");
  await field("Начало", "2027-07-14");
  await field("Окончание", "2027-07-17");
  await p
    .locator("dialog")
    .getByRole("button", { name: "Добавить", exact: true })
    .click();
  await btn("Подготовить заявку");
  await p
    .locator("dialog")
    .getByLabel("Участие", { exact: true })
    .selectOption("Очное");
  await p.getByText("Создать план поездки").click();
  await btn("Создать черновик");
  await btn("Фильтры поездки");
  const mixed = p.getByRole("checkbox", {
    name: "Поезд + самолёт",
    exact: true,
  });
  await field("Откуда", "Ростов-на-Дону");
  assert.ok(await mixed.isChecked());
  await snap("rostov-route");
  await mixed.uncheck();
  assert.equal(await p.getByLabel("Город пересадки").count(), 0);
  await p.keyboard.press("Escape");
  await btn("Фильтры поездки");
  assert.ok(!(await mixed.isChecked()));
  await field("Откуда", "Казань");
  await mixed.check();
  await field("Город пересадки", "Тула");
  await mixed.uncheck();
  assert.equal(await p.getByLabel("Город пересадки").count(), 0);
  await p.keyboard.press("Escape");
  assert.equal(await p.locator(".tripFilters:popover-open").count(), 0);
  await p.getByText("Расходы и экспорт").click();
  await field("Проживание", "4500");
  await snap("trip");
  await btn("Заявка");
  await field("Название выступления", "Тестовая заявка");
  await p.keyboard.press("Escape");
  await btn("Мои поездки");
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("run");
    ipcMain.handle("run", () => ({
      options: [
        {
          title: "Ночной поезд",
          category: "Поезд",
          leg: "out",
          amount: 3500,
          fares: { Плацкарт: 3500, Купе: 5000, СВ: 9000 },
          times: "18:10 → 06:10",
          duration: "12 ч",
          price: "от 3 500 ₽",
          url: "https://example.org/train",
        },
        {
          title: "Гостиница «Пример»",
          category: "Отель",
          leg: "hotel",
          amount: 67500,
          currency: "AMD",
          detail: "Тестовый адрес",
          duration: "800 м",
          price: "4 500 ₽ за ночь",
          url: "https://example.org/hotel",
        },
      ],
    }));
    ipcMain.removeHandler("exchange");
    ipcMain.handle("exchange", () => ({
      date: "2026-12-19",
      rates: { AMD: 0.2 },
    }));
    ipcMain.removeHandler("photo");
    ipcMain.handle("photo", () => "");
  });
  await btn("Подобрать маршрут и отели");
  await p.getByText("Ночной поезд").waitFor();
  await snap("travel");
  await p.locator(".offerLine input").first().check();
  const coach = p.locator(".coachSelect").first();
  assert.equal(await coach.inputValue(), "Плацкарт");
  await coach.selectOption("СВ");
  assert.match(await p.locator(".tripTotal").innerText(), /9\s000/);
  await p.keyboard.press("Meta+Shift+f");
  await btn("Купе");
  await btn("Плацкарт");
  await btn("Готово");
  assert.equal(await p.locator(".coachSelect option").count(), 2);
  assert.equal(await p.locator(".offerLine input").first().isChecked(), false);
  await coach.selectOption("Купе");
  await btn("Проживание · 1");
  await p
    .getByText(/67\s500 AMD/)
    .first()
    .waitFor();
  await snap("amd");
  await p.locator(".offerLine input").first().check();
  assert.match(await p.locator(".tripTotal").innerText(), /18\s500/);
  await btn("К оформлению");
  assert.equal(await p.locator(".bookingRow").count(), 2);
  await p.locator(".bookingRow input").first().check();
  await btn("Фильтры поездки");
  await p.getByText("Следить за ценами", { exact: true }).click();
  await btn("Готово");
  await btn("Свернуть");
  await btn("Обновить цены и маршрут");
  await p.getByText("К оформлению", { exact: true }).waitFor();
  await btn("К оформлению");
  assert.ok(await p.locator(".bookingRow input").first().isChecked());
  assert.match(await p.locator(".bookingSteps").innerText(), /Купе/);
  assert.match(await p.locator(".tripTotal").innerText(), /18\s500/);
  await btn("Перенести цены в смету");
  await snap("stay");
  await btn("Календарь");
  await snap("cal");
  await app.evaluate(({ BrowserWindow, nativeTheme }) => {
    nativeTheme.themeSource = "dark";
    BrowserWindow.getAllWindows()[0].setSize(920, 625);
  });
  await btn("Мобильность");
  await btn("Фильтры");
  const addTag = async (name) => {
    const box = p.getByPlaceholder("Добавить тему");
    await box.fill(name);
    await box.press("Enter");
  };
  const count = async () => p.locator(".topicList button").count();
  const original = await count();
  assert.equal(original, 3);
  for (let i = 0; i < 32; i++) await addTag("Направление " + i);
  const long = "Исследование ".repeat(18).trim();
  await addTag(long);
  await addTag("  биОгеография ");
  assert.equal(await count(), original + 33);
  await p.locator(".topicList button").last().scrollIntoViewIfNeeded();
  await snap("largeTags");
  assert.ok(
    await p
      .locator(".topicList")
      .evaluate(
        (el) =>
          el.clientHeight <= 80 &&
          el.scrollHeight > el.clientHeight &&
          el.scrollWidth === el.clientWidth,
      ),
  );
  await btn(long);
  assert.equal(await count(), original + 32);
  await btn("Убрать все");
  assert.equal(await count(), 0);
  await p.locator(".query").click();
  assert.ok(!(await p.locator(".searchFilters").isVisible()));
  await btn("Фильтры");
  assert.equal(await count(), 0);
  await btn("Из профиля");
  assert.equal(await count(), 3);
  await btn("Убрать все");
  await btn("Настройки");
  await p.getByLabel("Тема", { exact: true }).selectOption("dark");
  await p.getByText("Qwen", { exact: true }).click();
  await p.getByRole("button", { name: "Скачать Qwen3 0.6B" }).waitFor();
  await p.getByRole("button", { name: "Скачать Qwen3 4B" }).waitFor();
  await snap("settings");
  await btn("Мобильность");
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("run");
    ipcMain.handle("run", (_, task) => ({
      items: [
        {
          title: "Стажировка без модели",
          kind: "Стажировка",
          source: "https://example.org/internship",
          countryCode: task.input.countries[0],
          place: "Дубна",
          host: "Вуз",
          evidence: "Стажировка",
          start: "",
          end: "",
          deadline: "",
        },
      ],
    }));
  });
  await btn("Найти");
  await p.getByText("Стажировка без модели", { exact: true }).first().waitFor();
  await btn("Личный кабинет");
  await snap("profileSmall");
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("profile");
    ipcMain.handle("profile", (_, req) => {
      const stats = {
        source: "OpenAlex",
        name: "Тестовый автор",
        id: "A12345",
        org: "Университет",
        h: 12,
        i10: 15,
        count: 42,
        citations: 435,
        updated: new Date().toISOString(),
        years: [2, 8, 11, 45, 36, 55, 78, 94, 106].map((citations, i) => ({
          year: 2018 + i,
          citations,
        })),
      };
      if (req.mode === "find")
        return [
          {
            ...stats,
            ...(req.value === "Другой"
              ? { id: "A12346", name: "Другой автор" }
              : {}),
          },
        ];
      return { stats, papers: ["Земной покров", "Вторая работа"] };
    });
  });
  await btn("Найти автора");
  await btn("Это я");
  await p.getByText("Цитирования по годам").waitFor();
  await snap("metricsSmall");
  await field("Имя для сравнения", "Другой");
  await btn("Найти коллегу");
  await btn("Сравнить");
  await app.evaluate(({ BrowserWindow, nativeTheme }) => {
    nativeTheme.themeSource = "light";
    BrowserWindow.getAllWindows()[0].setSize(1210, 808);
  });
  await p.locator(".scroll").evaluate((el) => (el.scrollTop = 0));
  await snap("metrics");
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("checkUpdate");
    ipcMain.handle("checkUpdate", () => ({
      version: "0.8.14",
      size: 128000000,
    }));
  });
  await btn("Настройки");
  await btn("Проверить обновления");
  await p.getByRole("button", { name: /Скачать 0.8.14/ }).waitFor();
  await p.getByText("Проверять обновления при запуске").click();
  await snap("updates8");
  const about = p.getByRole("region", { name: "О приложении" });
  await about.scrollIntoViewIfNeeded();
  assert.equal(
    await about.getByRole("link", { name: "Telegram" }).getAttribute("href"),
    "https://t.me/d_krivoguz",
  );
  assert.equal(
    await about.getByRole("link", { name: "ЮФУ" }).getAttribute("href"),
    "https://sfedu.ru/",
  );
  await about
    .locator("img")
    .first()
    .evaluate((i) => i.decode());
  await about.locator(".university").evaluate((i) => i.decode());
  assert.equal(await about.locator("span").innerText(), "@d_krivoguz");
  const brand = await about.locator(".university").boundingBox();
  const channel = await about.locator("a").last().boundingBox();
  assert.equal(await p.locator("nav .aboutSci").count(), 0);
  assert.equal(await about.locator(".releaseIdentity").count(), 1);
  const tgIcon = await about.locator("a").last().locator("img").boundingBox();
  const tgText = await about.locator("span").boundingBox();
  assert.ok(brand.width >= 85 && brand.width <= 145);
  assert.ok(Math.abs(brand.x - tgIcon.x) < 1);
  assert.ok(Math.abs(brand.x + brand.width - tgText.x - tgText.width) < 1);
  assert.ok(
    channel.y >= brand.y + brand.height &&
      channel.y - brand.y - brand.height < 8,
  );
  assert.ok(
    brand.x > (await about.locator(".releaseIdentity").boundingBox()).x,
  );
  await snap("aboutDark9");
  await p.getByLabel("Тема", { exact: true }).selectOption("light");
  await snap("about9");
  await p.getByLabel("Тема", { exact: true }).selectOption("dark");
  await p.getByText("ChatGPT", { exact: true }).click();
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("run");
    ipcMain.removeHandler("exchange");
    ipcMain.handle("exchange", () => ({
      date: "2026-10-14",
      rates: { CNY: 12, VND: 0.003, USD: 80 },
    }));
    let checked = false;
    ipcMain.handle("run", async (event, task) => {
      if (task.mode === "tags")
        return {
          tags: [
            { label: "Геоморфология рек", papers: [1] },
            ...[
              "Геоинформатика",
              "Гидрология",
              "Геоинформатика",
              "Агроэкология",
              "Экология городов",
              "Дистанционное зондирование Земли",
              "Ландшафтоведение",
              "Океанология",
            ].map((label) => ({ label, papers: [1, 2] })),
          ],
        };
      if (task.input.group === "events") {
        if (checked) return { items: [] };
        checked = true;
      }
      if (task.input.group === "events")
        return {
          items: [
            {
              title: "Научные чтения · тест",
              kind: "Конференция",
              host: "Тестовый университет",
              countryCode: "RU",
              start: "2027-10-12",
              end: "2027-10-14",
              deadline: "2027-08-01",
              abstractDue: "2027-07-01",
              paperDue: "2027-08-30",
              dates: [{ label: "Оплата", date: "2027-09-10" }],
              attendance: "Очно и онлайн",
              coreRank: "A*",
              ccfRank: "B",
              fees: "Слушатели · бесплатно\nДокладчики · 950 CNY\nСтуденты · 2 000 000 VND",
              city: "Казань",
              theme: "Климатология",
              languages: "русский, английский",
              terms:
                "Организаторы сообщают, что традиционно принимаются заявки",
              ieeeRole: "Техническая поддержка",
              indexing: "РИНЦ · заявлено организатором",
              source: "https://example.org",
            },
          ],
        };
      const items = [
        {
          title: "Первая группа",
          start: "2027-01-03",
          countryCode: "RU",
          host: "РНФ",
          deadline: "2027-05-01",
          fees: "До 2 млн ₽ в год",
          eligibility: "Молодые учёные",
          priorities: "Науки о Земле",
          documents: "Анкета",
          source: "https://example.org",
        },
      ];
      event.sender.send("progress", {
        group: task.input.group,
        items,
        criteria: task.input,
      });
      await new Promise((resolve) => setTimeout(resolve, 2300));
      return {
        items: [
          ...items,
          {
            title: "Вторая группа",
            start: "2027-02-04",
            countryCode: "RU",
            host: "Минобрнауки",
            deadline: "2027-05-31",
          },
        ],
      };
    });
  });
  await btn("Конференции");
  await btn("Найти");
  const related = p.getByRole("radio", { name: "Смежные" });
  await related.click();
  await p.getByText("Научные чтения · тест").first().waitFor();
  await snap("searchList");
  const result = p
    .locator(".resultAction")
    .filter({ hasText: "Научные чтения · тест" })
    .first();
  assert.match(await result.innerText(), /IEEE/);
  const indexSelect = p.getByLabel("Индексация", { exact: true });
  await indexSelect.selectOption("IEEE");
  await p.getByRole("radio", { name: "Для меня" }).click();
  assert.equal(await indexSelect.inputValue(), "IEEE");
  await related.click();
  const ranks = p.getByLabel("Рейтинг конференций");
  await ranks.selectOption("ccfA");
  assert.equal(await result.count(), 0);
  await ranks.selectOption("A*");
  await result.waitFor();
  assert.match(await result.innerText(), /CORE A\*/);
  const byMode = p.getByLabel("Участие в результатах");
  await byMode.selectOption("заочно");
  assert.equal(await result.count(), 0);
  await byMode.selectOption("онлайн");
  await result.waitFor();
  assert.equal(await indexSelect.inputValue(), "IEEE");
  await p.getByText(/Вышла новая версия/).waitFor();
  await snap("ieee12");
  await btn("Скрыть уведомление");
  assert.equal(await p.locator(".updateLine").count(), 0);
  await ranks.selectOption("");
  await byMode.selectOption("");
  await indexSelect.selectOption("");
  const fee = result.locator(".feeShort");
  await fee.filter({ hasText: /11\s400 ₽/ }).waitFor();
  assert.match(await fee.getAttribute("title"), /950 CNY/);
  assert.doesNotMatch(
    await result.innerText(),
    /Очно|университет|CNY|VND|бесплатно/i,
  );
  await result.hover();
  await result.getByRole("button", { name: /Удалить из найденных/ }).click();
  assert.equal(await result.count(), 0);
  await p.getByRole("radio", { name: "Удалённые" }).click();
  await result.hover();
  await result.getByRole("button", { name: /Восстановить/ }).click();
  await related.click();
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("eventFacts");
    ipcMain.handle("eventFacts", () => ({}));
  });
  await p.getByText("Научные чтения · тест").first().click();
  await p
    .locator(".eventSpecs")
    .filter({ hasText: "русский, английский" })
    .waitFor();
  assert.equal(await p.getByText(/Организаторы сообщают/).count(), 0);
  await snap("facts");
  assert.match(await p.locator(".feeLine").innerText(), /6\s000 ₽/);
  const infoFee = p.getByRole("button", { name: "Все тарифы и условия" });
  await infoFee.hover();
  const bubble = p.locator(".feeLine .factBubble:popover-open");
  await bubble.waitFor();
  assert.match(await bubble.innerText(), /14\.10\.2026/);
  assert.match(await bubble.innerText(), /1 CNY = 12 ₽/);
  await infoFee.click();
  await bubble.waitFor();
  await bubble.evaluate((el) =>
    Promise.all(el.getAnimations().map((anim) => anim.finished)),
  );
  await p.screenshot({ path: "fee84.png", scale: "css" });
  await infoFee.click();
  await bubble.waitFor({ state: "hidden" });
  await p.getByRole("button", { name: "Сборник и индексация" }).hover();
  const indexingBubble = p
    .locator(".factBubble:popover-open")
    .filter({ hasText: /заявлено организатором/ });
  await indexingBubble.waitFor();
  await p.keyboard.press("Escape");
  await p.keyboard.press("Escape");
  await btn("Найти");
  await p.getByText("Результатов · 0").waitFor();
  await related.click();
  await p.getByText("Научные чтения · тест").first().waitFor();
  await btn("Финансирование");
  await btn("Фильтры");
  await btn("Климатология");
  await btn("Найти");
  assert.ok(!(await p.locator(".searchFilters").isVisible()));
  await p.getByText("Первая группа", { exact: true }).first().waitFor();
  await btn("Личный кабинет");
  await btn("Темы");
  await btn("Найти темы с ИИ после текущей задачи");
  await btn("Отменить анализ в очереди");
  await btn("Найти темы с ИИ после текущей задачи");
  await p.getByText("Геоморфология рек", { exact: true }).first().waitFor();
  await snap("topics7");
  assert.equal(await p.locator(".idea").count(), 8);
  assert.doesNotMatch(await p.locator(".ideas").innerText(), /Работы/);
  await btn("Убрать предложение Океанология");
  await p.locator(".idea").getByText("Геоинформатика", { exact: true }).click();
  await p
    .locator(".tags button")
    .getByText("Геоинформатика", { exact: true })
    .first()
    .waitFor();
  assert.equal(await p.locator(".idea").count(), 6);
  await btn("Календарь");
  await p
    .locator("nav")
    .getByRole("button", { name: /Финансирование/ })
    .click();
  await p.getByText("Вторая группа", { exact: true }).first().waitFor();
  await p.getByLabel("Фонд", { exact: true }).selectOption("РНФ");
  await p.locator(".fact").filter({ hasText: "До 2 млн ₽ в год" }).waitFor();
  await p.getByLabel("Фонд", { exact: true }).selectOption("");
  await snap("results");
  const y = async () => (await p.locator(".entry").first().boundingBox()).y;
  const top = await y();
  assert.ok(top < 175);
  assert.ok((await p.locator(".searchbox").boundingBox()).height <= 56);
  await btn("Фильтры");
  assert.equal(top, await y());
  await btn("Фильтры");
  assert.equal(top, await y());
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setSize(920, 625),
  );
  await p.getByLabel("Поисковый запрос").fill("Тест");
  await snap("resultsSmall");
  await btn("Очистить запрос");
  await btn("Фильтры");
  await p.getByLabel("Период").selectOption("custom");
  await p.getByLabel("С", { exact: true }).waitFor();
  await snap("custom");
  await btn("Обзор");
  await snap("dark");
  await app.close();
  ({ app, p } = await launch());
  await p.getByText("Мои поездки", { exact: true }).first().waitFor();
  let data = await p.evaluate(() => window.atlas.load());
  assert.ok(!data.results.funds.criteria.topics.includes("Климатология"));
  await p
    .locator("nav")
    .getByRole("button", { name: /Мобильность/ })
    .click();
  await btn("Фильтры");
  assert.equal(await count(), 0);
  await p
    .locator("nav")
    .getByRole("button", { name: /Конференции/ })
    .click();
  await btn("Фильтры");
  assert.equal(await count(), 2);
  assert.equal(
    await p.locator(".topicList").getByText("Биогеография").count(),
    0,
  );
  assert.equal(data.papers.length, 3);
  assert.equal(data.peers.length, 1);
  assert.equal(data.metrics.OpenAlex.h, 12);
  assert.deepEqual(data.criteria.events.countries, ["RU"]);
  assert.equal(data.entries.filter((x) => x.group !== "mobility").length, 4);
  assert.deepEqual(
    data.entries.filter((x) => x.group === "mobility").map((x) => x.title),
    ["Стажировка без модели"],
  );
  assert.equal(
    data.entries.find((x) => x.trip).trip.expenses["Проживание"],
    "13500",
  );
  assert.equal(
    data.entries.find((x) => x.trip).application.subject,
    "Тестовая заявка",
  );
  assert.equal(data.entries.find((x) => x.trip).calendar, true);
  assert.equal(data.profile.name, "Тест Пётр Иванович");
  assert.deepEqual(errors, []);
  // Check that opening and closing a transfer does not select or reset a ticket.
  await p.evaluate(async () => {
    const db = await window.atlas.load();
    const t = db.entries.find((x) => x.trip).trip;
    const train = t.plan.options.find((o) => o.leg === "out");
    t.plan.options.push({
      ...train,
      id: "transfer",
      title: "С пересадками",
      category: "Пересадка",
      via: "Москва",
      parts: Array.from({ length: 4 }, (_, i) => ({
        ...train,
        number: String(i),
        amount: 1000,
        category: "Самолёт",
        fares: undefined,
      })),
    });
    t.plan.selected.out = "transfer";
    await window.atlas.save(db);
  });
  await p.reload();
  await btn("Мои поездки");
  const expand = p.getByRole("button", { name: "4 участка", exact: true });
  await expand.click();
  const panel = p.locator(".transferPanel:visible");
  assert.equal(await panel.locator(".transferLeg").count(), 4);
  await panel.getByRole("button", { name: "Свернуть" }).click();
  assert.ok(await expand.isVisible());
  await expand.click();
  await p.locator(".transferDetails[aria-expanded=true]").click();
  assert.ok(await expand.isVisible());
  await expand.click();
  await p.keyboard.press("Escape");
  assert.equal(await panel.count(), 0);
  assert.ok(
    await p.locator(".offerLine:has(.transferDetails) input").isChecked(),
  );
  assert.deepEqual(errors, []);
  await app.evaluate(({ ipcMain }) => {
    for (const key of ["load", "profile", "run"]) ipcMain.removeHandler(key);
    ipcMain.handle("load", () => null);
    ipcMain.handle("profile", () => ({
      stats: { id: "0000-0002-1825-0097", source: "ORCID", name: "Тест" },
      papers: ["Гидрология рек", "ГИС и климатология"],
    }));
    ipcMain.handle("run", (_, task) => {
      globalThis.firstQuery = task.input;
      return { items: [] };
    });
  });
  await p.reload();
  await btn("Начать");
  await btn("Продолжить");
  await field("Поиск автора", "0000-0002-1825-0097");
  await btn("Загрузить");
  const tag = p.locator(".setupReview .tags button[title]").first();
  const removed = await tag.innerText();
  await tag.click();
  await btn("Найти конференции");
  await p.locator(".resultHeading").first().waitFor();
  const query = await app.evaluate(() => globalThis.firstQuery);
  assert.equal(query.group, "events");
  assert.ok(query.topics.length && !query.topics.includes(removed));
  assert.deepEqual(errors, []);
  console.log("PASS Mac workflow");
} catch (e) {
  await snap("error");
  console.log(await p.locator("body").innerText(), errors);
  throw e;
} finally {
  await app.close();
}
