import { Document, Image, Link, Page, Path, renderToBuffer, Svg, Text, View } from "@react-pdf/renderer";
import {
  Arrow,
  BG,
  BLUE,
  clean,
  DropboxMark,
  INK,
  INNER,
  isDropbox,
  PAD,
  PAGE_SIZE,
  Pill,
  plural,
  prepareFonts,
  SOFT,
  W,
  WINE,
  WineFade,
  WineFill,
  type PlanPdfImages
} from "@/lib/plan/pdf";

/*
  Picked reels or carousels as a PDF, made on the server (app/api/reels/pdf, app/api/carousels/pdf),
  so the button downloads the file at once instead of opening the print dialog.
  The same look as the plan PDF: pages as wide as a phone. First the list, then a page per item
  with a big clean cover, the title and buttons. Like the plan PDF it has no statuses and no notes,
  and no Figma links: the file is for those who publish, not for our kitchen.
*/

export type SelectionButton = { label: string; url: string; tone: "dropbox" | "dark" | "light" };

export type SelectionItem = {
  id: string;
  title: string;
  /** «Рилс», «YouTube», «System 012». */
  kind: string;
  /** Project, zone, slides: what is known, joined with « · ». */
  meta: string;
  cover: string | null;
  /** Carousels: the picture with all the slides. */
  wide?: string | null;
  buttons: SelectionButton[];
};

export type SelectionInput = {
  /** «Рилс» or «Карусели». */
  heading: string;
  accountLabel: string;
  /** «16 декабря 2026». */
  dateLabel: string;
  noun: [string, string, string];
  items: SelectionItem[];
};

export type SelectionImages = { covers: PlanPdfImages; wide: Record<string, { data: Buffer; width: number; height: number }> };

const ROWS_PER_PAGE = 30;
const itemId = (item: SelectionItem) => `item-${item.id}`;
const number = (index: number) => String(index + 1).padStart(2, "0");

function Chevron({ size, color }: { size: number; color: string }) {
  return (
    <Svg viewBox="0 0 24 24" style={{ width: size, height: size, flexShrink: 0 }}>
      <Path d="m9 5 7 7-7 7" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

function Thumb({ item, images, width, height, radius }: { item: SelectionItem; images: SelectionImages; width: number; height: number; radius: number }) {
  const image = images.covers[item.id];
  return (
    <View style={{ width, height, borderRadius: radius, overflow: "hidden", backgroundColor: "#dcd7d2", flexShrink: 0 }}>
      {image ? <Image src={{ data: image.small, format: "jpg" }} style={{ width, height, objectFit: "cover" }} /> : null}
    </View>
  );
}

/* ---------- The list ---------- */

function ListPage({ input, rows, from, first, images }: { input: SelectionInput; rows: SelectionItem[]; from: number; first: boolean; images: SelectionImages }) {
  const count = input.items.length;
  return (
    <Page size={PAGE_SIZE} wrap={false} bookmark={first ? "Список" : `Список, с ${from + 1}`} style={{ fontFamily: "Inter", backgroundColor: BG, color: INK, paddingBottom: 24 }}>
      {first ? (
        <>
          <View id="list" style={{ position: "absolute", left: 0, top: 0, width: W, height: 480 }}>
            <WineFade id="top-list" />
          </View>
          <View style={{ paddingHorizontal: PAD + 4, paddingTop: 30, color: "#fff" }}>
            <View style={{ height: 40, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 13, fontWeight: 600, letterSpacing: 3.4 }}>NOBÉL</Text>
              <Pill color={WINE}>{input.accountLabel}</Pill>
            </View>
            <Text style={{ marginTop: 20, fontSize: 14, color: "#ead9de" }}>Подборка на {input.dateLabel}</Text>
            <Text style={{ marginTop: 4, fontSize: 54, fontWeight: 500, letterSpacing: 54 * -0.042, lineHeight: 1.1 }}>{input.heading}</Text>
            <Text style={{ marginTop: 10, fontSize: 15, color: "#ead9de" }}>
              {count} {plural(count, ...input.noun)}
            </Text>
          </View>
        </>
      ) : (
        <View style={{ height: 24 }} />
      )}

      <View style={{ marginTop: first ? 22 : 0, marginHorizontal: 12, borderRadius: 26, backgroundColor: "#fff", paddingHorizontal: 12 }}>
        {rows.map((item, index) => {
          const dropbox = item.buttons.find((button) => button.tone === "dropbox");
          return (
            <View key={item.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, height: 92, borderTopWidth: index ? 1 : 0, borderTopColor: "#efebe8" }}>
              <Link src={`#${itemId(item)}`} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 11, textDecoration: "none", color: INK }}>
                <Text style={{ width: 20, fontSize: 12, fontWeight: 600, color: SOFT }}>{number(from + index)}</Text>
                <Thumb item={item} images={images} width={58} height={72} radius={14} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: 600, letterSpacing: -0.3, lineHeight: 1.2, maxLines: 2, textOverflow: "ellipsis" }}>{clean(item.title)}</Text>
                  <Text style={{ marginTop: 3, fontSize: 12, color: SOFT, maxLines: 1, textOverflow: "ellipsis" }}>{[item.kind, item.meta].filter(Boolean).join(" · ")}</Text>
                </View>
                {dropbox ? null : <Chevron size={16} color="#c9c4c0" />}
              </Link>
              {dropbox ? (
                <Link src={dropbox.url} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: BLUE, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  {isDropbox(dropbox.url) ? <DropboxMark size={20} /> : <Arrow size={20} color="#fff" />}
                </Link>
              ) : null}
            </View>
          );
        })}
      </View>
    </Page>
  );
}

/* ---------- One item ---------- */

function Button({ button, width }: { button: SelectionButton; width?: number }) {
  const background = button.tone === "dropbox" ? BLUE : button.tone === "dark" ? INK : "#fff";
  const color = button.tone === "light" ? INK : "#fff";
  return (
    <Link
      src={button.url}
      style={{ ...(width ? { width } : { flex: 1 }), height: 56, borderRadius: 28, backgroundColor: background, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, textDecoration: "none" }}
    >
      {button.tone === "dropbox" && isDropbox(button.url) ? <DropboxMark size={20} /> : null}
      <Text style={{ fontSize: 16, fontWeight: 600, color }}>{button.label}</Text>
      {button.tone === "dropbox" ? null : <Arrow size={16} color={color} />}
    </Link>
  );
}

function Buttons({ buttons }: { buttons: SelectionButton[] }) {
  if (!buttons.length) return null;
  const [main, ...rest] = buttons;
  // Dropbox and one more fit a line (as in the plan); with more, Dropbox gets its own line.
  if (rest.length <= 1 && main.tone === "dropbox") {
    return (
      <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
        <Button button={main} />
        {rest[0] ? <Button button={rest[0]} width={112} /> : null}
      </View>
    );
  }
  const others = main.tone === "dropbox" ? rest : buttons;
  return (
    <View style={{ marginTop: 16, gap: 8 }}>
      {main.tone === "dropbox" ? <Button button={main} /> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {others.map((button) => (
          <Button key={button.label} button={button} />
        ))}
      </View>
    </View>
  );
}

function ItemPage({ item, index, total, images }: { item: SelectionItem; index: number; total: number; images: SelectionImages }) {
  const cover = images.covers[item.id];
  const wide = images.wide[item.id];
  const height = INNER * 1.25;
  const wideHeight = wide ? Math.min(INNER * 1.2, (INNER - 16) * (wide.height / wide.width)) : 0;
  return (
    <Page size={PAGE_SIZE} wrap={false} bookmark={clean(item.title)} style={{ fontFamily: "Inter", backgroundColor: BG, color: INK, paddingHorizontal: PAD, paddingBottom: 28 }}>
      <View id={itemId(item)} style={{ paddingTop: 26, paddingBottom: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ fontSize: 15, fontWeight: 500, color: SOFT }}>
          {number(index)} из {total}
        </Text>
        <Link src="#list" style={{ textDecoration: "none" }}>
          <View style={{ height: 40, borderRadius: 20, paddingHorizontal: 16, backgroundColor: "#fff", justifyContent: "center" }}>
            <Text style={{ fontSize: 13, fontWeight: 500, color: INK }}>‹  Список</Text>
          </View>
        </Link>
      </View>

      {/* The cover stays clean: covers carry their own text, so nothing is laid over them. */}
      <View style={{ width: INNER, height, borderRadius: 30, overflow: "hidden", backgroundColor: WINE }}>
        {cover ? (
          <Image src={{ data: cover.big, format: "jpg" }} style={{ position: "absolute", left: 0, top: 0, width: INNER, height, objectFit: "cover" }} />
        ) : (
          <WineFill width={INNER} height={height} id={`no-cover-${item.id}`} />
        )}
      </View>

      <View style={{ marginTop: 16, paddingHorizontal: 4 }}>
        <Text style={{ fontSize: 24, fontWeight: 600, letterSpacing: -0.8, lineHeight: 1.16 }}>{clean(item.title)}</Text>
        <Text style={{ marginTop: 5, fontSize: 14, lineHeight: 1.35, color: SOFT }}>{[item.kind, item.meta].filter(Boolean).join(" · ")}</Text>
      </View>

      <Buttons buttons={item.buttons} />

      {wide ? (
        <View style={{ marginTop: 18, borderRadius: 24, backgroundColor: "#fff", padding: 8 }}>
          <Text style={{ fontSize: 13, fontWeight: 500, color: SOFT, marginLeft: 6, marginTop: 2, marginBottom: 8 }}>Все слайды</Text>
          <Image src={{ data: wide.data, format: "jpg" }} style={{ width: INNER - 16, height: wideHeight, objectFit: "contain", borderRadius: 16 }} />
        </View>
      ) : null}
    </Page>
  );
}

/* ---------- The file ---------- */

export const selectionTitle = (input: SelectionInput) => `${input.heading} ${input.accountLabel} — подборка ${input.dateLabel}`;

export async function renderSelectionPdf(input: SelectionInput, images: SelectionImages) {
  prepareFonts();
  const chunks: SelectionItem[][] = [];
  for (let at = 0; at < input.items.length; at += ROWS_PER_PAGE) chunks.push(input.items.slice(at, at + ROWS_PER_PAGE));
  if (!chunks.length) chunks.push([]);
  return renderToBuffer(
    <Document title={selectionTitle(input)} author="NOBÉL" language="ru">
      {chunks.map((rows, index) => (
        <ListPage key={index} input={input} rows={rows} from={index * ROWS_PER_PAGE} first={index === 0} images={images} />
      ))}
      {input.items.map((item, index) => (
        <ItemPage key={item.id} item={item} index={index} total={input.items.length} images={images} />
      ))}
    </Document>
  );
}
