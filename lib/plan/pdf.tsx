import path from "node:path";
import { Fragment, type ReactNode } from "react";
import { Defs, Document, Font, Image, LinearGradient, Link, Page, Path, Rect, renderToBuffer, Stop, Svg, Text, View } from "@react-pdf/renderer";
import { isTrashCard, slotKey, visibleWeeks, type PlanCard, type PlanSlots, type SlotPos } from "@/lib/plan/board";
import { DAY_RU, longDateRu, monthNameRu, monthTitleRu, planDate, plannerDayOrder, toIsoDate, weekRangeRu } from "@/lib/plan/dates";
import { cleanRefUrl, shortDate } from "@/lib/reels";
import type { PlannedDay, PlannedWeek, ProjectKey } from "@/lib/types";

/*
  The plan as a PDF made for phones: pages are as wide as a phone (390) and as tall as what is on them.
  Month file: the overview (next up, what needs attention, weeks with covers and titles), then every week as a chapter — its list of days, then a page per planned day.
  Week file: just that chapter. Buttons at the top lead one step back: day → week → month.
  A day page: big clean cover, title, «Открыть в Dropbox», REF, backups.
  Built on the server (app/api/plan/pdf), so it looks the same from an iPhone and from a computer.
*/

const W = 390;
const PAD = 20;
const INNER = W - PAD * 2;
/** No height: the page grows with its content, so nothing is ever cut or pushed over something else. */
const PAGE_SIZE = { width: W } as unknown as [number, number];

const BG = "#f3f0ed";
const INK = "#121113";
const SOFT = "#6d6a6c";
const FAINT = "#a6a2a3";
const WINE = "#6e2639";
const BLUE = "#0061fe";
const GREEN = "#2f7d4f";
const AMBER = "#b8632a";
const RED = "#c2332b";

const fontFile = (name: string) => path.join(process.cwd(), "assets", "fonts", name);

let fontsReady = false;
function prepareFonts() {
  if (fontsReady) return;
  Font.register({
    family: "Inter",
    fonts: [
      { src: fontFile("Inter-Regular.ttf"), fontWeight: 400 },
      { src: fontFile("Inter-Medium.ttf"), fontWeight: 500 },
      { src: fontFile("Inter-SemiBold.ttf"), fontWeight: 600 }
    ]
  });
  // Never break a word with a hyphen.
  Font.registerHyphenationCallback((word) => [word]);
  fontsReady = true;
}

/** Covers as JPEG: `big` for the day page, `small` for lists. */
export type PlanPdfImages = Record<string, { big: Buffer; small: Buffer }>;

export type PlanPdfInput = {
  account: ProjectKey;
  accountLabel: string;
  month: string;
  /** One week, or the whole month when null. */
  week: PlannedWeek | null;
  slots: PlanSlots;
  cards: Record<string, PlanCard>;
  /** "2026-12-11": the day the file is made. */
  today: string;
  /** Address of the Plan on the site, for «Открыть План на сайте». */
  siteUrl: string | null;
};

type DayPlan = { week: PlannedWeek; day: PlannedDay; date: Date | null; main: PlanCard | null; backups: PlanCard[] };

export function planPdfDays({ account, month, week, slots, cards }: PlanPdfInput): DayPlan[] {
  const weeks = week ? [week] : visibleWeeks(slots, account, month);
  return weeks.flatMap((item) =>
    plannerDayOrder.map((day) => {
      const at = (pos: SlotPos) => cards[slots[slotKey({ account, month, week: item, day, pos })] || ""] ?? null;
      return { week: item, day, date: planDate(month, item, day), main: at(0), backups: [at(1), at(2)].filter((card): card is PlanCard => Boolean(card)) };
    })
  );
}

/* ---------- Words ---------- */

/** Inter has no emoji: without this they print as empty boxes. */
const clean = (text: string) => text.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "").replace(/\s+/g, " ").trim();

function kindName(card: PlanCard) {
  if (card.kind === "carousel") return card.number != null ? `System Carousel ${String(card.number).padStart(3, "0")}` : "System Carousel";
  if (card.kind === "post") return "Карусель";
  return card.type_slug === "youtube" ? "YouTube" : "Рилс";
}

function state(card: PlanCard) {
  if (card.published_at) return { label: `Выложен ${shortDate(card.published_at)}`, color: GREEN };
  if (isTrashCard(card)) return { label: "В корзине", color: SOFT };
  if (card.status_slug === "trial") return { label: "Пробный", color: AMBER };
  if (card.status_slug === "not_ready") return { label: "Не готова", color: RED };
  return { label: card.kind === "reel" ? "Готов" : "Готова", color: GREEN };
}

/** Short kind for narrow places, the same words as on the site. */
function kindShort(card: PlanCard) {
  if (card.kind === "carousel") return card.number != null ? `System ${String(card.number).padStart(3, "0")}` : "System";
  return kindName(card);
}

/** A title for a narrow column: a word that cannot fit a line is shortened, so it never runs into the next column. */
const narrow = (title: string) =>
  clean(title)
    .split(" ")
    .map((word) => (word.length > 10 ? `${word.slice(0, 8)}…` : word))
    .join(" ");

const needsWork = (card: PlanCard) => !card.published_at && (card.status_slug === "not_ready" || isTrashCard(card) || !webLink(card.link));
function problem(card: PlanCard) {
  const parts = [];
  if (isTrashCard(card)) parts.push("в корзине");
  if (card.status_slug === "not_ready") parts.push("не готова");
  if (!webLink(card.link)) parts.push("нет ссылки на Dropbox");
  const text = parts.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function plural(count: number, one: string, few: string, many: string) {
  const tens = count % 100;
  const ones = count % 10;
  if (tens > 10 && tens < 20) return many;
  return ones === 1 ? one : ones > 1 && ones < 5 ? few : many;
}

const webLink = (value: string | null) => (value && /^https?:\/\//i.test(value.trim()) ? value.trim() : null);
const refLink = (card: PlanCard) => webLink(card.ref_url ? cleanRefUrl(card.ref_url) : null);
const isDropbox = (link: string) => /^https?:\/\/([^/]+\.)?dropbox\.com\//i.test(link);
const metaOf = (card: PlanCard) => clean([card.project_name, card.room_zone].filter(Boolean).join(" · "));
const dayId = (item: DayPlan) => `${item.week}-${item.day}`;
const weekName = (week: PlannedWeek) => `Неделя ${week.replace("week_", "")}`;
const hasPage = (item: DayPlan) => Boolean(item.main || item.backups.length);

/* ---------- Small pieces ---------- */

function DropboxMark({ size, color = "#fff" }: { size: number; color?: string }) {
  return (
    <Svg viewBox="0 0 24 24" style={{ width: size, height: size }}>
      <Path fill={color} d="M6 1.8 0 5.7l6 3.9 6-3.9-6-3.9Zm12 0-6 3.9 6 3.9 6-3.9-6-3.9ZM0 13.5l6 3.9 6-3.9-6-3.9-6 3.9Zm18-3.9-6 3.9 6 3.9 6-3.9-6-3.9ZM6 18.7l6 3.9 6-3.9-6-3.9-6 3.9Z" />
    </Svg>
  );
}

function Arrow({ size, color }: { size: number; color: string }) {
  return (
    <Svg viewBox="0 0 24 24" style={{ width: size, height: size }}>
      <Path d="M7 17 17 7M8 7h9v9" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

function Chevron({ size, color }: { size: number; color: string }) {
  return (
    <Svg viewBox="0 0 24 24" style={{ width: size, height: size, flexShrink: 0 }}>
      <Path d="m9 5 7 7-7 7" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

/** Where the item stands: a tick when it is out, a ring for a trial reel, otherwise a dot in the colour of its status. */
function StateMark({ card, size = 7 }: { card: PlanCard; size?: number }) {
  if (!card.published_at && card.status_slug === "trial" && !isTrashCard(card)) return <View style={{ width: size + 1, height: size + 1, borderRadius: size, borderWidth: 1.8, borderColor: AMBER, flexShrink: 0 }} />;
  if (!card.published_at) return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: state(card).color, flexShrink: 0 }} />;
  return (
    <Svg viewBox="0 0 24 24" style={{ width: size + 4, height: size + 4, flexShrink: 0 }}>
      <Path d="m4 12.5 5.2 5.2L20 7" stroke={GREEN} strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

function WineFill({ width, height, id }: { width: number; height: number; id: string }) {
  return (
    <Svg viewBox={`0 0 ${width} ${height}`} style={{ position: "absolute", left: 0, top: 0, width, height }}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#3f101e" />
          <Stop offset="0.5" stopColor="#7a2c41" />
          <Stop offset="1" stopColor="#b5607a" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width={width} height={height} fill={`url(#${id})`} />
    </Svg>
  );
}

function Pill({ children, color = INK, background = "#fff" }: { children: string; color?: string; background?: string }) {
  return (
    <View style={{ height: 28, borderRadius: 14, paddingHorizontal: 12, backgroundColor: background, justifyContent: "center" }}>
      <Text style={{ fontSize: 12, fontWeight: 600, color }}>{children}</Text>
    </View>
  );
}

function Thumb({ card, images, width, height, radius }: { card: PlanCard; images: PlanPdfImages; width: number; height: number; radius: number }) {
  const image = images[card.id];
  return (
    <View style={{ width, height, borderRadius: radius, overflow: "hidden", backgroundColor: "#dcd7d2", flexShrink: 0 }}>
      {image ? <Image src={{ data: image.small, format: "jpg" }} style={{ width, height, objectFit: "cover" }} /> : null}
    </View>
  );
}

/** Round blue Dropbox button for rows. 44 pt: easy to hit with a thumb. */
function RoundDropbox({ link }: { link: string }) {
  return (
    <Link src={link} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: BLUE, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      {isDropbox(link) ? <DropboxMark size={20} /> : <Arrow size={20} color="#fff" />}
    </Link>
  );
}

function RoundRef({ link }: { link: string }) {
  return (
    <Link src={link} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: BG, alignItems: "center", justifyContent: "center", flexShrink: 0, textDecoration: "none" }}>
      <Text style={{ fontSize: 11, fontWeight: 600, color: INK }}>REF</Text>
    </Link>
  );
}

/* ---------- First page ---------- */

function WinePage({
  id,
  bookmark,
  corner,
  kicker,
  title,
  titleSize,
  days,
  extra,
  children
}: {
  id: string;
  bookmark: string;
  corner: ReactNode;
  kicker: string;
  title: string;
  titleSize: number;
  days: DayPlan[];
  extra?: ReactNode;
  children: ReactNode;
}) {
  const planned = days.filter((item) => item.main).length;
  const backups = days.reduce((sum, item) => sum + item.backups.length, 0);

  return (
    <Page size={PAGE_SIZE} wrap={false} bookmark={bookmark} style={{ fontFamily: "Inter", backgroundColor: BG, color: INK, paddingBottom: 24 }}>
      <View id={id} style={{ position: "absolute", left: 0, top: 0, width: W, height: 330 }}>
        <WineFill width={W} height={330} id={`top-${id}`} />
      </View>

      <View style={{ paddingHorizontal: PAD + 4, paddingTop: 30, color: "#fff" }}>
        <View style={{ height: 40, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontSize: 13, fontWeight: 600, letterSpacing: 3.4 }}>NOBÉL</Text>
          {corner}
        </View>
        <Text style={{ marginTop: 20, fontSize: 14, color: "#ead9de" }}>{kicker}</Text>
        <Text style={{ marginTop: 4, fontSize: titleSize, fontWeight: 500, letterSpacing: titleSize * -0.042, lineHeight: 1.1 }}>{title}</Text>
        <View style={{ flexDirection: "row", gap: 22, marginTop: 14 }}>
          <Count value={`${planned}/${days.length}`} label="в плане" />
          <Count value={String(backups)} label="запасных" />
          <Count value={String(days.length - planned)} label="свободно" />
        </View>
        {extra}
      </View>

      <View style={{ marginTop: 22, marginHorizontal: 12 }}>{children}</View>
    </Page>
  );
}

/** White button at the top right: one step back. */
function BackButton({ to, children }: { to: string; children: string }) {
  return (
    <Link src={`#${to}`} style={{ textDecoration: "none" }}>
      <View style={{ height: 40, borderRadius: 20, paddingHorizontal: 16, backgroundColor: "#fff", justifyContent: "center" }}>
        <Text style={{ fontSize: 13, fontWeight: 500, color: INK }}>‹  {children}</Text>
      </View>
    </Link>
  );
}

function MonthPage({ input, days, images }: { input: PlanPdfInput; days: DayPlan[]; images: PlanPdfImages }) {
  const weeks = Array.from(new Set(days.map((item) => item.week)));
  const ahead = days.filter((item): item is DayPlan & { main: PlanCard } => Boolean(item.main && !item.main.published_at && item.date && toIsoDate(item.date) >= input.today));
  const next = ahead[0];
  const problems = ahead.filter((item) => needsWork(item.main));
  const planned = days.flatMap((item) => (item.main ? [item.main] : []));
  const [year, month, day] = input.today.split("-").map(Number);

  return (
    <WinePage
      id="month"
      bookmark="Месяц"
      corner={<Pill color={WINE}>{input.accountLabel}</Pill>}
      kicker={`План публикаций на ${longDateRu(new Date(year, month - 1, day))}`}
      title={monthNameRu(input.month)}
      titleSize={54}
      days={days}
      extra={<MonthBar weeks={weeks} days={days} />}
    >
      <View style={{ gap: 10 }}>
        {next ? <NextUp item={next} card={next.main} images={images} /> : null}
        {problems.length ? <Attention items={problems} /> : null}
        {weeks.map((week) => {
          const own = days.filter((item) => item.week === week);
          return own.some(hasPage) ? <WeekCard key={week} month={input.month} week={week} days={own} images={images} /> : <EmptyWeek key={week} month={input.month} week={week} />;
        })}
        {planned.length ? <Legend cards={planned} /> : null}
        {input.siteUrl ? (
          <Link src={input.siteUrl} style={{ height: 52, borderRadius: 26, backgroundColor: "#fff", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, textDecoration: "none" }}>
            <Text style={{ fontSize: 15, fontWeight: 600, color: INK }}>Открыть План на сайте</Text>
            <Arrow size={16} color={INK} />
          </Link>
        ) : null}
      </View>
    </WinePage>
  );
}

/** The month in one line: a block per week, a dash per day, white when something is planned. */
function MonthBar({ weeks, days }: { weeks: PlannedWeek[]; days: DayPlan[] }) {
  return (
    <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
      {weeks.map((week) => (
        <View key={week} style={{ flex: 1, flexDirection: "row", gap: 3 }}>
          {days
            .filter((item) => item.week === week)
            .map((item) => (
              <View key={item.day} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: item.main ? "#fff" : "rgba(255,255,255,.26)" }} />
            ))}
        </View>
      ))}
    </View>
  );
}

/** The nearest publication, with its Dropbox button right here. */
function NextUp({ item, card, images }: { item: DayPlan; card: PlanCard; images: PlanPdfImages }) {
  const link = webLink(card.link);
  const ref = refLink(card);
  const status = state(card);
  const to = `#${dayId(item)}`;
  return (
    <View style={{ backgroundColor: "#fff", borderRadius: 30, padding: 12, flexDirection: "row", gap: 14 }}>
      <Link src={to} style={{ width: 116, height: 145 }}>
        <Thumb card={card} images={images} width={116} height={145} radius={20} />
      </Link>
      <View style={{ flex: 1, justifyContent: "space-between", paddingTop: 4 }}>
        <Link src={to} style={{ textDecoration: "none", color: INK }}>
          <Text style={{ fontSize: 13, fontWeight: 600, color: WINE }}>
            Ближайшая · {DAY_RU[item.day].short}, {item.date ? longDateRu(item.date) : ""}
          </Text>
          <Text style={{ marginTop: 4, width: 200, fontSize: 20, fontWeight: 600, letterSpacing: -0.6, lineHeight: 1.15, maxLines: 2, textOverflow: "ellipsis" }}>{clean(card.title)}</Text>
          <Text style={{ marginTop: 3, fontSize: 13, color: SOFT }}>
            {kindName(card)} · <Text style={{ fontWeight: 600, color: status.color }}>{status.label}</Text>
          </Text>
        </Link>
        <View style={{ flexDirection: "row", gap: 6, marginTop: 8 }}>
          {link ? (
            <Link src={link} style={{ flex: 1, height: 44, borderRadius: 22, backgroundColor: BLUE, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, textDecoration: "none" }}>
              {isDropbox(link) ? <DropboxMark size={17} /> : null}
              <Text style={{ fontSize: 15, fontWeight: 600, color: "#fff" }}>{isDropbox(link) ? "Dropbox" : "Открыть"}</Text>
            </Link>
          ) : (
            <Link src={to} style={{ flex: 1, height: 44, borderRadius: 22, backgroundColor: BG, alignItems: "center", justifyContent: "center", textDecoration: "none" }}>
              <Text style={{ fontSize: 14, fontWeight: 500, color: INK }}>Открыть день</Text>
            </Link>
          )}
          {ref ? (
            <Link src={ref} style={{ width: 62, height: 44, borderRadius: 22, backgroundColor: INK, alignItems: "center", justifyContent: "center", textDecoration: "none" }}>
              <Text style={{ fontSize: 14, fontWeight: 600, color: "#fff" }}>REF</Text>
            </Link>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** Planned days ahead that cannot go out yet. Nothing to fix — no block. */
function Attention({ items }: { items: (DayPlan & { main: PlanCard })[] }) {
  const shown = items.slice(0, 4);
  return (
    <View style={{ backgroundColor: "#fbeee2", borderRadius: 26, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 }}>
      <Text style={{ fontSize: 16, fontWeight: 600, letterSpacing: -0.3, color: "#7d3f16" }}>
        {items.length} {plural(items.length, "день требует", "дня требуют", "дней требуют")} внимания
      </Text>
      {shown.map((item, index) => (
        <Link key={dayId(item)} src={`#${dayId(item)}`} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 50, borderTopWidth: index ? 1 : 0, borderTopColor: "#f0dcc9", textDecoration: "none", color: INK }}>
          <Text style={{ width: 40, fontSize: 14, fontWeight: 600 }}>
            {DAY_RU[item.day].short} {item.date?.getDate()}
          </Text>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontWeight: 500, maxLines: 1, textOverflow: "ellipsis" }}>{clean(item.main.title)}</Text>
            <Text style={{ fontSize: 12, color: "#9a5422" }}>{problem(item.main)}</Text>
          </View>
          <Chevron size={15} color="#9a5422" />
        </Link>
      ))}
      {items.length > shown.length ? <Text style={{ fontSize: 13, color: "#9a5422", paddingBottom: 8 }}>И ещё {items.length - shown.length}: смотрите в неделях ниже</Text> : null}
    </View>
  );
}

/** A week with something in it: five covers with format, status and title under them. */
function WeekCard({ month, week, days, images }: { month: string; week: PlannedWeek; days: DayPlan[]; images: PlanPdfImages }) {
  const pad = 13;
  const gap = 7;
  const cell = (W - 24 - pad * 2 - gap * 4) / 5;
  const filled = days.filter((item) => item.main).length;

  return (
    <View style={{ backgroundColor: "#fff", borderRadius: 28, paddingHorizontal: pad, paddingBottom: 15 }}>
      <Link src={`#${week}`} style={{ height: 50, flexDirection: "row", alignItems: "center", textDecoration: "none", color: INK }}>
        <Text style={{ flex: 1, fontSize: 17, fontWeight: 600, letterSpacing: -0.4 }}>
          {weekName(week)} <Text style={{ fontSize: 14, fontWeight: 400, letterSpacing: 0, color: SOFT }}>{"\u00a0"}{weekRangeRu(month, week)}</Text>
        </Text>
        <Text style={{ fontSize: 13, fontWeight: 500, color: filled === days.length ? GREEN : SOFT, marginRight: 4 }}>
          {filled} из {days.length}
        </Text>
        <Chevron size={15} color={SOFT} />
      </Link>
      <View style={{ flexDirection: "row", gap }}>
        {days.map((item) => {
          const card = item.main;
          const body = (
            <>
              <Text style={{ fontSize: 12, color: SOFT, marginBottom: 5 }}>
                {DAY_RU[item.day].short} <Text style={{ fontWeight: 600, color: card ? INK : SOFT }}>{item.date?.getDate()}</Text>
              </Text>
              {card ? (
                <>
                  <Thumb card={card} images={images} width={cell} height={cell * 1.25} radius={14} />
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 3.5, marginTop: 7 }}>
                    <StateMark card={card} size={6} />
                    <Text style={{ fontSize: 9.5, letterSpacing: -0.1, color: SOFT }}>{kindShort(card)}</Text>
                  </View>
                  <Text style={{ marginTop: 2, fontSize: 10.5, fontWeight: 600, letterSpacing: -0.2, lineHeight: 1.2, color: INK, maxLines: 3, textOverflow: "ellipsis" }}>{narrow(card.title)}</Text>
                  {item.backups.length ? <Text style={{ marginTop: 3, fontSize: 10, fontWeight: 500, color: WINE }}>+{item.backups.length} запас</Text> : null}
                </>
              ) : (
                <>
                  <View style={{ width: cell, height: cell * 1.25, borderRadius: 14, backgroundColor: BG }} />
                  <Text style={{ marginTop: 6, fontSize: 10.5, color: SOFT }}>{item.backups.length ? "Только запас" : "Свободно"}</Text>
                </>
              )}
            </>
          );
          return hasPage(item) ? (
            <Link key={item.day} src={`#${dayId(item)}`} style={{ width: cell, overflow: "hidden", textDecoration: "none" }}>
              {body}
            </Link>
          ) : (
            <View key={item.day} style={{ width: cell }}>
              {body}
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Nothing planned: one quiet line instead of five empty boxes. */
function EmptyWeek({ month, week }: { month: string; week: PlannedWeek }) {
  return (
    <View style={{ height: 50, borderRadius: 25, backgroundColor: "#e9e4df", paddingHorizontal: 18, flexDirection: "row", alignItems: "center" }}>
      <Text style={{ flex: 1, fontSize: 15, fontWeight: 500, letterSpacing: -0.2, color: SOFT }}>
        {weekName(week)} <Text style={{ fontSize: 13, fontWeight: 400, letterSpacing: 0 }}>{"\u00a0"}{weekRangeRu(month, week)}</Text>
      </Text>
      <Text style={{ fontSize: 13, color: SOFT }}>свободна</Text>
    </View>
  );
}

/** Explains only the marks that are on this page. */
function Legend({ cards }: { cards: PlanCard[] }) {
  const marks = new Map<string, PlanCard>();
  for (const card of cards) {
    const label = card.published_at ? "выложен" : state(card).label.toLowerCase().replace("готова", "готов");
    if (!marks.has(label)) marks.set(label, card);
  }
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 14, rowGap: 4, paddingVertical: 4 }}>
      {Array.from(marks, ([label, card]) => (
        <View key={label} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <StateMark card={card} />
          <Text style={{ fontSize: 12, color: SOFT }}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

function WeekPage({ input, week, days, images }: { input: PlanPdfInput; week: PlannedWeek; days: DayPlan[]; images: PlanPdfImages }) {
  return (
    <WinePage
      id={week}
      bookmark={`${weekName(week)}, ${weekRangeRu(input.month, week)}`}
      corner={input.week ? <Pill color={WINE}>{input.accountLabel}</Pill> : <BackButton to="month">Весь месяц</BackButton>}
      kicker={`${weekName(week)} · ${monthTitleRu(input.month)}`}
      title={weekRangeRu(input.month, week)}
      titleSize={weekRangeRu(input.month, week).length > 12 ? 36 : 44}
      days={days}
    >
      <WeekList days={days} images={images} />
    </WinePage>
  );
}

function Count({ value, label }: { value: string; label: string }) {
  return (
    <Text style={{ fontSize: 12, color: "#ead9de" }}>
      <Text style={{ fontSize: 20, fontWeight: 500, letterSpacing: -0.6, color: "#fff" }}>{value}</Text>{"\u00a0\u00a0"}{label}
    </Text>
  );
}

/** One week: a row per day with its own Dropbox button. */
function WeekList({ days, images }: { days: DayPlan[]; images: PlanPdfImages }) {
  return (
    <View style={{ backgroundColor: "#fff", borderRadius: 30, paddingHorizontal: 14, paddingVertical: 6 }}>
      {days.map((item, index) => {
        const card = item.main;
        const link = card ? webLink(card.link) : null;
        const date = (
          <View style={{ width: 34, alignItems: "center", flexShrink: 0 }}>
            <Text style={{ fontSize: 12, fontWeight: 500, color: SOFT }}>{DAY_RU[item.day].short}</Text>
            <Text style={{ fontSize: 20, fontWeight: 500, letterSpacing: -0.6, color: card ? INK : FAINT }}>{item.date?.getDate()}</Text>
          </View>
        );
        return (
          <View key={item.day} style={{ flexDirection: "row", alignItems: "center", gap: 12, height: 92, borderTopWidth: index ? 1 : 0, borderTopColor: "#efebe8" }}>
            {card ? (
              <Link src={`#${dayId(item)}`} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12, textDecoration: "none", color: INK }}>
                {date}
                <Thumb card={card} images={images} width={58} height={72} radius={14} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: 600, letterSpacing: -0.3, lineHeight: 1.2, maxLines: 2, textOverflow: "ellipsis" }}>{clean(card.title)}</Text>
                  <Text style={{ marginTop: 3, fontSize: 12, color: SOFT, maxLines: 1, textOverflow: "ellipsis" }}>{kindName(card)}</Text>
                  <Text style={{ marginTop: 1, fontSize: 12, color: SOFT }}>
                    <Text style={{ fontWeight: 600, color: state(card).color }}>{state(card).label}</Text>
                    {item.backups.length ? ` · +${item.backups.length} ${plural(item.backups.length, "запасной", "запасных", "запасных")}` : ""}
                  </Text>
                </View>
              </Link>
            ) : (
              <>
                {date}
                <View style={{ width: 58, height: 72, borderRadius: 14, backgroundColor: BG }} />
                <Text style={{ flex: 1, fontSize: 15, color: FAINT }}>{item.backups.length ? "Есть только запасной" : "Свободно"}</Text>
              </>
            )}
            {link ? <RoundDropbox link={link} /> : null}
          </View>
        );
      })}
    </View>
  );
}

/* ---------- A day ---------- */

function DayPage({ item, images }: { item: DayPlan; images: PlanPdfImages }) {
  const card = item.main;
  const note = card?.notes ? clean(card.notes) : "";
  const title = `${DAY_RU[item.day].long}, ${item.date ? longDateRu(item.date) : ""}`;
  return (
    <Page size={PAGE_SIZE} wrap={false} bookmark={title} style={{ fontFamily: "Inter", backgroundColor: BG, color: INK, paddingHorizontal: PAD, paddingBottom: 28 }}>
      <View id={dayId(item)} style={{ paddingTop: 26, paddingBottom: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
        <View>
          <Text style={{ fontSize: 28, fontWeight: 500, letterSpacing: -1, lineHeight: 1.1 }}>{DAY_RU[item.day].long}</Text>
          <Text style={{ marginTop: 2, fontSize: 15, color: SOFT }}>{item.date ? longDateRu(item.date) : ""}</Text>
        </View>
        <BackButton to={item.week}>{weekName(item.week)}</BackButton>
      </View>

      {card ? <MainCard card={card} images={images} id={dayId(item)} /> : null}

      {note ? (
        <View style={{ marginTop: 10, borderRadius: 20, backgroundColor: "#fff", paddingHorizontal: 16, paddingVertical: 12 }}>
          <Text style={{ fontSize: 14, lineHeight: 1.4, color: INK }}>{note}</Text>
        </View>
      ) : null}

      {item.backups.length ? (
        <View style={{ marginTop: 18 }}>
          <Text style={{ fontSize: 14, fontWeight: 500, color: SOFT, marginLeft: 4 }}>Запасные</Text>
          {item.backups.map((backup) => (
            <BackupRow key={backup.id} card={backup} images={images} />
          ))}
        </View>
      ) : null}
    </Page>
  );
}

/** The cover stays clean: covers carry their own text, so nothing is laid over them. */
function MainCard({ card, images, id }: { card: PlanCard; images: PlanPdfImages; id: string }) {
  const image = images[card.id];
  const link = webLink(card.link);
  const ref = refLink(card);
  const status = state(card);
  const meta = metaOf(card);
  const height = INNER * 1.25;

  return (
    <View>
      <View style={{ width: INNER, height, borderRadius: 30, overflow: "hidden", backgroundColor: WINE }}>
        {image ? <Image src={{ data: image.big, format: "jpg" }} style={{ position: "absolute", left: 0, top: 0, width: INNER, height, objectFit: "cover" }} /> : <WineFill width={INNER} height={height} id={`no-cover-${id}`} />}
      </View>

      <View style={{ marginTop: 16, paddingHorizontal: 4 }}>
        <Text style={{ fontSize: 24, fontWeight: 600, letterSpacing: -0.8, lineHeight: 1.16 }}>{clean(card.title)}</Text>
        <Text style={{ marginTop: 5, fontSize: 14, lineHeight: 1.35, color: SOFT }}>
          {kindName(card)} · <Text style={{ fontWeight: 600, color: status.color }}>{status.label}</Text>
          {meta ? ` · ${meta}` : ""}
        </Text>
      </View>

      {link || ref ? (
        <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
          {link ? (
            <Link src={link} style={{ flex: 1, height: 56, borderRadius: 28, backgroundColor: BLUE, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, textDecoration: "none" }}>
              {isDropbox(link) ? <DropboxMark size={20} /> : null}
              <Text style={{ fontSize: 16, fontWeight: 600, color: "#fff" }}>{isDropbox(link) ? "Открыть в Dropbox" : "Открыть ссылку"}</Text>
            </Link>
          ) : null}
          {ref ? (
            <Link src={ref} style={{ width: link ? 104 : INNER, height: 56, borderRadius: 28, backgroundColor: INK, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, textDecoration: "none" }}>
              <Text style={{ fontSize: 16, fontWeight: 600, color: "#fff" }}>REF</Text>
              <Arrow size={17} color="#fff" />
            </Link>
          ) : null}
        </View>
      ) : (
        <View style={{ marginTop: 16, height: 56, borderRadius: 28, backgroundColor: "#e8e3df", alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 14, color: SOFT }}>Ссылки на Dropbox пока нет</Text>
        </View>
      )}
    </View>
  );
}

function BackupRow({ card, images }: { card: PlanCard; images: PlanPdfImages }) {
  const link = webLink(card.link);
  const ref = refLink(card);
  return (
    <View style={{ marginTop: 8, height: 64, borderRadius: 22, backgroundColor: "#fff", paddingLeft: 8, paddingRight: 10, flexDirection: "row", alignItems: "center", gap: 11 }}>
      <Thumb card={card} images={images} width={40} height={48} radius={14} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 14, fontWeight: 600, letterSpacing: -0.2, lineHeight: 1.2, maxLines: 2, textOverflow: "ellipsis" }}>{clean(card.title)}</Text>
        <Text style={{ marginTop: 1, fontSize: 12, color: SOFT, maxLines: 1, textOverflow: "ellipsis" }}>{kindName(card)}</Text>
      </View>
      {ref ? <RoundRef link={ref} /> : null}
      {link ? <RoundDropbox link={link} /> : null}
    </View>
  );
}

/* ---------- The file ---------- */

/** A plain function: renderToBuffer wants the <Document> element itself. */
function planDocument({ input, days, images, title }: { input: PlanPdfInput; days: DayPlan[]; images: PlanPdfImages; title: string }) {
  // In the month file an empty week has no chapter: it is only in the calendar.
  const weeks = input.week ? [input.week] : Array.from(new Set(days.filter(hasPage).map((item) => item.week)));
  return (
    <Document title={title} author="NOBÉL" language="ru">
      {input.week ? null : <MonthPage input={input} days={days} images={images} />}
      {weeks.map((week) => {
        const own = days.filter((item) => item.week === week);
        return (
          <Fragment key={week}>
            <WeekPage input={input} week={week} days={own} images={images} />
            {own.filter(hasPage).map((item) => (
              <DayPage key={dayId(item)} item={item} images={images} />
            ))}
          </Fragment>
        );
      })}
    </Document>
  );
}

export function planPdfTitle({ accountLabel, month, week }: PlanPdfInput) {
  return week ? `План ${accountLabel} — ${weekRangeRu(month, week)}` : `План ${accountLabel} — ${monthTitleRu(month)}`;
}

export async function renderPlanPdf(input: PlanPdfInput, images: PlanPdfImages) {
  prepareFonts();
  const days = planPdfDays(input);
  return renderToBuffer(planDocument({ input, days, images, title: planPdfTitle(input) }));
}
