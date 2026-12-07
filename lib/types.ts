export type CardCropMode = "cover" | "contain" | "crop";
export type CardAspectRatio = "9:16" | "16:9" | "1:1" | "4:5" | "custom";
export type ProjectKey = "main" | "mena";
export type BloggerMaterialType = "script" | "video" | "none";
export type BloggerStatusColor = "gray" | "blue" | "green" | "yellow" | "orange" | "red" | "purple";
export type PlannedWeek = "week_1" | "week_2" | "week_3" | "week_4" | "week_5";
export type PlannedDay = "monday" | "tuesday" | "wednesday" | "thursday";
export type PlanEntryRole = "main" | "alternative";
export type PlanMetadataCatalogKind = "projects" | "rooms" | "categories";

export const ARCHIVE_STATUS_SLUG = "archive";

export interface PlanMetadataCatalogs {
  projects: string[];
  rooms: string[];
  categories: string[];
}

export interface StatusRow {
  id: string;
  title: string;
  slug: string;
  color: string;
  sort_order: number;
  is_active: boolean;
  show_on_public: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CardTypeRow {
  id: string;
  title: string;
  slug: string;
  default_aspect_ratio: CardAspectRatio;
  default_height_px: number;
  default_crop_mode: CardCropMode;
  is_active: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface ContentCard {
  id: string;
  title: string;
  project_key: ProjectKey;
  type_id: string;
  status_id: string;
  link: string;
  thumbnail_url: string | null;
  aspect_ratio: CardAspectRatio;
  height_px: number;
  crop_mode: CardCropMode;
  sort_order: number;
  is_hidden: boolean;
  is_pinned: boolean;
  is_archived: boolean;
  archived_at: string | null;
  archived_from_status_id: string | null;
  project_name?: string | null;
  room_zone?: string | null;
  content_category?: string | null;
  ready_for_plan?: boolean;
  planned_month?: string | null;
  planned_week?: PlannedWeek | null;
  planned_day?: PlannedDay | null;
  scheduled_for_date?: string | null;
  is_main_pick?: boolean;
  alternative_for?: string | null;
  plan_priority?: number | null;
  subtitle: string | null;
  notes: string | null;
  created_at?: string;
  updated_at?: string;
  status?: StatusRow;
  type?: CardTypeRow;
}

export interface BloggerRow {
  id: string;
  username: string | null;
  display_name: string;
  avatar_url: string | null;
  followers: number | null;
  price: string | null;
  price_description: string | null;
  status: string | null;
  status_color: BloggerStatusColor;
  notes: string | null;
  instagram_url: string | null;
  material_type: BloggerMaterialType;
  material_url: string | null;
  created_at?: string;
  updated_at?: string;
}

export type MediaAudienceType = "followers" | "monthly_views" | "email" | "print";

export interface MediaOutletRow {
  id: string;
  name: string;
  logo_url: string | null;
  region: string | null;
  languages: string | null;
  founded_year: number | null;
  audience: number | null;
  audience_type: MediaAudienceType;
  audience_note: string | null;
  instagram_url: string | null;
  website_url: string | null;
  extra_url: string | null;
  formats: string | null;
  price: string | null;
  price_note: string | null;
  price_alt: string | null;
  price_alt_note: string | null;
  payment_terms: string | null;
  offer_until: string | null;
  open_questions: string | null;
  status: string | null;
  status_color: BloggerStatusColor;
  notes: string | null;
  created_at?: string;
  updated_at?: string;
}

export type CarouselFlag = "no_photos" | "need_drawing" | "need_video" | "waiting_reply" | "urgent";

export interface CarouselStatusRow {
  id: string;
  title: string;
  slug: string;
  color: string;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CarouselRow {
  id: string;
  project_key: ProjectKey;
  number: number;
  title: string;
  project: string | null;
  cover_url: string | null;
  preview_url: string | null;
  slides_count: number | null;
  videos_count: number | null;
  status_id: string;
  status_changed_at: string;
  flags: CarouselFlag[];
  dropbox_url: string | null;
  figma_url: string | null;
  texts_url: string | null;
  instagram_url: string | null;
  designer: string | null;
  copywriter: string | null;
  created_on: string;
  ready_at: string | null;
  publish_on: string | null;
  published_at: string | null;
  notes: string | null;
  is_hidden: boolean;
  is_archived: boolean;
  feed_card_id: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface CarouselStatusEventRow {
  id: string;
  carousel_id: string;
  status_id: string | null;
  status_title: string;
  changed_at: string;
}

export interface CarouselsData {
  statuses: CarouselStatusRow[];
  carousels: CarouselRow[];
  events: CarouselStatusEventRow[];
}

export interface PlanWeekRow {
  id: string;
  project_key: ProjectKey;
  month_label: string;
  month_sort_date: string;
  week_key: PlannedWeek;
  created_at?: string;
  updated_at?: string;
}

export interface PlanEntryRow {
  id: string;
  plan_week_id: string;
  card_id: string;
  day_key: PlannedDay;
  role: PlanEntryRole;
  position: number;
  created_at?: string;
  updated_at?: string;
}

export const STATUS_PRIORITY: Record<string, number> = {
  done: 1,
  "waiting-feedback": 2,
  revisions: 3,
  "in-progress": 4,
  target: 5,
  trial: 6
};

export const DEFAULT_STATUS_SEED: Omit<StatusRow, "id" | "created_at" | "updated_at">[] = [
  { title: "Готово", slug: "done", color: "#16a34a", sort_order: 1, is_active: true, show_on_public: true },
  { title: "Ждет обратной связи", slug: "waiting-feedback", color: "#d97706", sort_order: 2, is_active: true, show_on_public: true },
  { title: "На правках", slug: "revisions", color: "#dc2626", sort_order: 3, is_active: true, show_on_public: true },
  { title: "В работе", slug: "in-progress", color: "#2563eb", sort_order: 4, is_active: true, show_on_public: true },
  { title: "Таргет", slug: "target", color: "#db2777", sort_order: 5, is_active: true, show_on_public: true },
  { title: "Пробный режим", slug: "trial", color: "#0d9488", sort_order: 6, is_active: true, show_on_public: true }
];

export const DEFAULT_TYPE_SEED: Omit<CardTypeRow, "id" | "created_at" | "updated_at">[] = [
  { title: "Reels", slug: "reels", default_aspect_ratio: "9:16", default_height_px: 420, default_crop_mode: "cover", is_active: true, sort_order: 1 },
  { title: "YouTube", slug: "youtube", default_aspect_ratio: "16:9", default_height_px: 300, default_crop_mode: "cover", is_active: true, sort_order: 2 },
  { title: "Carousel", slug: "carousel", default_aspect_ratio: "4:5", default_height_px: 360, default_crop_mode: "cover", is_active: true, sort_order: 3 },
  { title: "Post", slug: "post", default_aspect_ratio: "1:1", default_height_px: 340, default_crop_mode: "contain", is_active: true, sort_order: 4 },
  { title: "Story", slug: "story", default_aspect_ratio: "9:16", default_height_px: 380, default_crop_mode: "cover", is_active: true, sort_order: 5 },
  { title: "Custom", slug: "custom", default_aspect_ratio: "custom", default_height_px: 320, default_crop_mode: "crop", is_active: true, sort_order: 6 }
];
