// サイトに載せるリンクの型と、検証・並べ替え・グループ分けの純粋関数。
// 画面から切り離してあるので src/lib/domain/links.test.ts でテストしている。

export const CATEGORIES = [
  { id: "app", label: "Webアプリ", description: "作って公開しているアプリ" },
  { id: "blog", label: "ブログ", description: "書いている記事・ブログ" },
  { id: "portfolio", label: "ポートフォリオ", description: "制作物・作品" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export type LinkItem = {
  /** 表示名 */
  title: string;
  /** リンク先（http:// か https://） */
  url: string;
  /** ひとこと説明 */
  description?: string;
  category: CategoryId;
  /** 公開・更新した時期。"2026-11" か "2026-11-06" の形。並び順（新しい順）に使う。画面には出さない */
  date?: string;
  /** ソースコードなどの補足リンク */
  repo?: string;
  /** アイコンにする絵文字や文字（2文字まで）。なければ名前の頭文字 */
  icon?: string;
  /** アイコンの画像。public/ の下に置いた画像の場所（"/icons/xxx.png" の形）。あれば icon より優先 */
  iconImage?: string;
};

export type SocialLink = {
  label: string;
  url: string;
};

export type Profile = {
  name: string;
  /** 名前の下に出す一行 */
  tagline?: string;
  /** 自己紹介（段落ごとに配列） */
  bio?: string[];
  socials?: SocialLink[];
};

export type SiteContent = {
  profile: Profile;
  items: LinkItem[];
};

const ICON_IMAGE_PATTERN = /^\/icons\/[a-z0-9][a-z0-9-]*\.(png|jpg|webp|svg)$/;
const DATE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/;

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** 表示用のドメイン名（www. は省く）。URL として読めなければ空文字 */
export function displayHost(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** 内容の誤りを日本語の文の配列で返す。空なら問題なし */
export function validateSite(site: SiteContent): string[] {
  const errors: string[] = [];
  const categoryIds = new Set<string>(CATEGORIES.map((c) => c.id));

  if (!site.profile.name.trim()) errors.push("profile.name が空です");
  site.profile.socials?.forEach((s, i) => {
    if (!s.label.trim()) errors.push(`profile.socials[${i}] の label が空です`);
    if (!isHttpUrl(s.url))
      errors.push(`profile.socials[${i}] の url が http(s) ではありません: ${s.url}`);
  });

  const seen = new Map<string, number>();
  site.items.forEach((item, i) => {
    const where = `items[${i}]（${item.title || "無題"}）`;
    if (!item.title.trim()) errors.push(`${where} の title が空です`);
    if (!isHttpUrl(item.url))
      errors.push(`${where} の url が http(s) ではありません: ${item.url}`);
    if (item.repo !== undefined && !isHttpUrl(item.repo))
      errors.push(`${where} の repo が http(s) ではありません: ${item.repo}`);
    if (!categoryIds.has(item.category))
      errors.push(`${where} の category が不明です: ${item.category}`);
    if (item.date !== undefined && !DATE_PATTERN.test(item.date))
      errors.push(`${where} の date は "YYYY-MM" か "YYYY-MM-DD" で書いてください: ${item.date}`);

    if (item.icon !== undefined && (graphemeCount(item.icon.trim()) === 0 || graphemeCount(item.icon) > 2))
      errors.push(`${where} の icon は1〜2文字にしてください: ${item.icon}`);

    if (item.iconImage !== undefined && !ICON_IMAGE_PATTERN.test(item.iconImage))
      errors.push(`${where} の iconImage は "/icons/名前.png" の形（png・jpg・webp・svg）にしてください: ${item.iconImage}`);

    const first = seen.get(item.url);
    if (first !== undefined)
      errors.push(`${where} の url が items[${first}] と重複しています: ${item.url}`);
    else seen.set(item.url, i);
  });

  return errors;
}

/** 新しい順（日付なしは最後）、同じなら名前順。元の配列は変えない */
export function sortItems(items: readonly LinkItem[]): LinkItem[] {
  return [...items].sort((a, b) => {
    if (a.date && b.date && a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.date && !b.date) return -1;
    if (!a.date && b.date) return 1;
    return a.title.localeCompare(b.title, "ja");
  });
}

export type CategoryGroup = {
  id: CategoryId;
  label: string;
  description: string;
  items: LinkItem[];
};

/** CATEGORIES の順にまとめる。項目のないカテゴリは含めない */
export function groupByCategory(items: readonly LinkItem[]): CategoryGroup[] {
  return CATEGORIES.map((c) => ({
    id: c.id,
    label: c.label,
    description: c.description,
    items: sortItems(items.filter((item) => item.category === c.id)),
  })).filter((g) => g.items.length > 0);
}

/** 見た目の文字数（絵文字の組み合わせも1文字と数える） */
export function graphemeCount(value: string): number {
  return [...new Intl.Segmenter("ja", { granularity: "grapheme" }).segment(value)].length;
}

/** アイコンに出す文字。icon があればそれ、なければ名前の最初の1文字（英字は大文字） */
export function iconText(item: Pick<LinkItem, "title" | "icon">): string {
  if (item.icon?.trim()) return item.icon.trim();
  const first = new Intl.Segmenter("ja", { granularity: "grapheme" }).segment(item.title.trim())[Symbol.iterator]().next();
  return first.done ? "?" : first.value.segment.toUpperCase();
}

/**
 * アイコンの背景色。白い文字が読める濃さの色から、名前で決まった1つを返す。
 * 同じ名前なら毎回同じ色になる。
 */
export const ICON_COLORS = [
  "#2563eb", // blue-600
  "#7c3aed", // violet-600
  "#c026d3", // fuchsia-600
  "#dc2626", // red-600
  "#c2410c", // orange-700
  "#15803d", // green-700
  "#0f766e", // teal-700
  "#0369a1", // sky-700
] as const;

export function iconColor(seed: string): string {
  let hash = 0;
  for (const ch of seed) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0;
  return ICON_COLORS[hash % ICON_COLORS.length];
}
