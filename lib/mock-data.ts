import { BloggerRow, CardTypeRow, ContentCard, DEFAULT_STATUS_SEED, DEFAULT_TYPE_SEED, StatusRow } from "@/lib/types";
import { SHELF_STATUSES } from "@/lib/reels";

// «Креативы» (status-3) and «Отложенные» (status-4) are added by the site itself in the real database.
const statuses: StatusRow[] = [...DEFAULT_STATUS_SEED, ...Object.values(SHELF_STATUSES).map((shelf, index) => ({ ...shelf, sort_order: 3 + index, is_active: true, show_on_public: true }))].map(
  (status, index) => ({
    ...status,
    id: `status-${index + 1}`
  })
);

const types: CardTypeRow[] = DEFAULT_TYPE_SEED.map((type, index) => ({
  ...type,
  id: `type-${index + 1}`
}));

// Demo reels for the local preview (no Supabase): every state is represented.
const DAY = 86_400_000;
const demoImages = [
  "photo-1600585154340-be6161a56a0c",
  "photo-1600607687939-ce8a6c25118c",
  "photo-1600566753190-17f0baa2a6c3",
  "photo-1600210492486-724fe5c67fb0",
  "photo-1616486338812-3dadae4b4ace",
  "photo-1618221195710-dd6b41faaea6",
  "photo-1615873968403-89e068629265",
  "photo-1600121848594-d8644e57abab",
  "photo-1617806118233-18e1de247200",
  "photo-1600573472550-8090b5e0745e"
];
const demo: Array<[string, string | null, "main" | "mena", number, "ready" | "trial" | "creative" | "postponed" | "trash", boolean, string | null]> = [
  ["Kitchen Verde Alpi", "Florence", "main", 1, "ready", false, null],
  ["Fire Lounge — вечерний свет", "Dona Rosa", "main", 2, "trial", false, "https://www.instagram.com/reel/C9xAbCdEf12/?igsh=MTc4bWx6dWZ0"],
  ["Brass Living Room", "Golovinski", "main", 4, "trial", true, "https://www.instagram.com/reel/C8kLmNoPq34/"],
  ["Private Cinema", "Mulholland", "main", 9, "ready", true, null],
  ["Sunken Lounge", "Mulholland", "main", 12, "ready", false, null],
  ["White Yacht", "Club Villa", "main", 16, "trash", false, null],
  ["Staircases — детали", null, "main", 20, "trial", false, null],
  ["Soft Forms", "Club Villa", "main", 25, "ready", true, null],
  ["Dubai Marina — гостиная", "Marina", "mena", 3, "ready", false, null],
  ["Palm Villa — спальня", "Palm", "mena", 11, "trial", false, null],
  ["Marble Bath — идея для рекламы", "Florence", "main", 6, "creative", false, null],
  ["Garden Pavilion", "Club Villa", "main", 14, "postponed", false, null]
];

const rawCards: ContentCard[] = demo.map(([title, project, account, daysAgo, state, published, ref], index) => {
  const created = new Date(Date.now() - daysAgo * DAY).toISOString();
  return {
    id: `card-${index + 1}`,
    title,
    project_key: account,
    type_id: index === 3 ? "type-2" : "type-1",
    status_id: state === "trial" ? "status-2" : state === "creative" ? "status-3" : state === "postponed" ? "status-4" : "status-1",
    link: "https://www.dropbox.com/scl/fo/demo/demo?rlkey=demo",
    thumbnail_url: `https://images.unsplash.com/${demoImages[index % demoImages.length]}?w=720&q=70`,
    aspect_ratio: index === 3 ? "16:9" : "9:16",
    height_px: 420,
    crop_mode: "cover",
    sort_order: index + 1,
    is_hidden: false,
    is_pinned: false,
    is_archived: state === "trash",
    archived_at: state === "trash" ? created : null,
    archived_from_status_id: state === "trash" ? "status-1" : null,
    project_name: project,
    published_at: published ? new Date(Date.now() - Math.max(0, daysAgo - 1) * DAY).toISOString() : null,
    status_changed_at: created,
    ref_url: ref,
    subtitle: null,
    notes: index === 1 ? "Запустить в пробном режиме в пятницу" : null,
    created_at: created,
    updated_at: created
  };
});

const cards: ContentCard[] = rawCards.map((card) => ({
  ...card,
  status: statuses.find((status) => status.id === card.status_id),
  type: types.find((type) => type.id === card.type_id)
}));

export const mockDashboard = {
  statuses,
  types,
  cards,
  bloggers: [] as BloggerRow[]
};

export function getMockData() {
  return mockDashboard;
}
