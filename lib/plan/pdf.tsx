import path from "node:path";
import { Fragment, type ReactNode } from "react";
import { Defs, Document, Font, Image, LinearGradient, Link, Page, Path, Rect, renderToBuffer, Stop, Svg, Text, View } from "@react-pdf/renderer";
import { isTrashCard, slotKey, visibleWeeks, type PlanCard, type PlanSlots, type SlotPos } from "@/lib/plan/board";
import { DAY_RU, longDateRu, monthNameRu, monthTitleRu, planDate, plannerDayOrder, weekRangeRu } from "@/lib/plan/dates";
import { cleanRefUrl, shortDate } from "@/lib/reels";
import type { PlannedDay, PlannedWeek, ProjectKey } from "@/lib/types";

/*
  The plan as a PDF made for phones: pages are as wide as a phone (390) and as tall as what is on them.
  Month file: the calendar, then every week as a chapter — its list of days, then a page per planned day.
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
  if (card.status_slug === "not_ready") return { label: "Не готова", color: AMBER };
  return { label: card.kind === "reel" ? "Готов" : "Готова", color: GREEN };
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
  children
}: {
  id: string;
  bookmark: string;
  corner: ReactNode;
  kicker: string;
  title: string;
  titleSize: number;
  days: DayPlan[];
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
  return (
    <WinePage id="month" bookmark="Календарь" corner={<Pill color={WINE}>{input.accountLabel}</Pill>} kicker="План публикаций" title={monthNameRu(input.month)} titleSize={54} days={days}>
      <Calendar days={days} images={images} />
    </WinePage>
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
      <Text style={{ fontSize: 20, fontWeight: 500, letterSpacing: -0.6, color: "#fff" }}>{value}</Text> {label}
    </Text>
  );
}

/** Month: five columns, a row per week. A planned day shows its cover and jumps to its page. */
function Calendar({ days, images }: { days: DayPlan[]; images: PlanPdfImages }) {
  const weeks = Array.from(new Set(days.map((item) => item.week)));
  const gap = 7;
  const cardPad = 14;
  const cell = (W - 24 - cardPad * 2 - gap * 4) / 5;
  const cellHeight = cell * 1.25;

  return (
    <View style={{ backgroundColor: "#fff", borderRadius: 30, padding: cardPad, paddingTop: 16 }}>
      <View style={{ flexDirection: "row", gap }}>
        {plannerDayOrder.map((day) => (
          <Text key={day} style={{ width: cell, textAlign: "center", fontSize: 12, fontWeight: 500, color: SOFT }}>
            {DAY_RU[day].short}
          </Text>
        ))}
      </View>
      {weeks.map((week) => {
        const planned = days.some((item) => item.week === week && hasPage(item));
        const name = <Text style={{ fontSize: 12, fontWeight: 600, color: planned ? WINE : FAINT }}>{weekName(week)}</Text>;
        return (
        <View key={week} style={{ marginTop: 10 }}>
          {planned ? (
            <Link src={`#${week}`} style={{ flexDirection: "row", alignItems: "center", gap: 2, height: 24, textDecoration: "none" }}>
              {name}
              <Arrow size={12} color={WINE} />
            </Link>
          ) : (
            <View style={{ height: 24, justifyContent: "center" }}>{name}</View>
          )}
          <View style={{ flexDirection: "row", gap }}>
          {days
            .filter((item) => item.week === week)
            .map((item) => {
              const cellBody = (
                <>
                  <Text style={{ textAlign: "center", fontSize: 13, fontWeight: item.main ? 600 : 400, color: item.main ? INK : FAINT }}>{item.date ? String(item.date.getDate()) : ""}</Text>
                  <View style={{ marginTop: 3 }}>
                    {item.main ? (
                      <Thumb card={item.main} images={images} width={cell} height={cellHeight} radius={13} />
                    ) : (
                      <View style={{ width: cell, height: cellHeight, borderRadius: 13, backgroundColor: BG, alignItems: "center", justifyContent: "center" }}>
                        {item.backups.length ? <Text style={{ fontSize: 10, color: SOFT }}>запас</Text> : null}
                      </View>
                    )}
                  </View>
                </>
              );
              return hasPage(item) ? (
                <Link key={item.day} src={`#${dayId(item)}`} style={{ width: cell, textDecoration: "none" }}>
                  {cellBody}
                </Link>
              ) : (
                <View key={item.day} style={{ width: cell }}>
                  {cellBody}
                </View>
              );
            })}
          </View>
        </View>
        );
      })}
      <Text style={{ marginTop: 13, textAlign: "center", fontSize: 12, color: SOFT }}>Нажмите на обложку или на неделю</Text>
    </View>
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
