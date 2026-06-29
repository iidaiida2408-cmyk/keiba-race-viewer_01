import { z } from "zod";
import { COOKIE_NAME } from "../shared/const.js";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import * as cheerio from "cheerio";

// =============================================
// netkeiba スクレイピング ヘルパー
// =============================================

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "ja,en-US;q=0.7,en;q=0.3",
  Referer: "https://race.netkeiba.com/top/",
};

async function fetchHtml(url: string): Promise<string> {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
  const buffer = await res.arrayBuffer();
  // netkeiba は EUC-JP / Shift_JIS ではなく UTF-8 なので直接 decode
  return new TextDecoder("utf-8").decode(buffer);
}

// =============================================
// 型定義
// =============================================

export interface RaceInfo {
  raceId: string;
  raceName: string;
  raceNumber: number;
  venue: string;
  date: string;
  startTime: string;
  distance: string;
  surface: string; // 芝 / ダート / 障害
  direction: string; // 右 / 左
  weather: string;
  trackCondition: string;
  grade: string; // G1 / G2 / G3 / OP / etc.
  details: string;
}

export interface Horse {
  wakuNumber: number; // 枠番 1-8
  horseNumber: number; // 馬番
  horseName: string;
  horseId: string;
  sex: string; // 牡 / 牝 / セ
  age: number;
  weight: string; // 斤量
  jockey: string;
  jockeyId: string;
  trainer: string;
  trainerId: string;
  horseWeight: string; // 馬体重（増減）
  odds: string; // 単勝オッズ
  popularity: string; // 人気
}

export interface RaceListItem {
  raceId: string;
  raceNumber: number;
  raceName: string;
  startTime: string;
  distance: string;
  surface: string;
  numHorses: string;
}

export interface KaisaiInfo {
  kaisaiName: string; // 例: "1回函館6日目"
  venueCode: string;
  venueName: string;
  races: RaceListItem[];
}

// =============================================
// スクレイピング関数
// =============================================

async function scrapeRaceList(kaisaiDate: string): Promise<KaisaiInfo[]> {
  const url = `https://race.netkeiba.com/top/race_list_sub.html?kaisai_date=${kaisaiDate}`;
  const html = await fetchHtml(url);
  const $ = cheerio.load(html);

  const kaisaiList: KaisaiInfo[] = [];

  $(".RaceList_DataList").each((_, block) => {
    const titleEl = $(block).find(".RaceList_DataTitle");
    const kaisaiName = titleEl.text().trim();

    // 競馬場名を抽出（例: "1回函館6日目" -> "函館", "2回 福島 2日目" -> "福島"）
    const venueMatch = kaisaiName.match(/\d+回\s*(.+?)\s*\d+日目/);
    const venueName = venueMatch ? venueMatch[1].trim() : kaisaiName;

    // 最初のrace_idから場コードを取得
    const firstLink = $(block).find("a[href*='race_id=']").first();
    const firstHref = firstLink.attr("href") || "";
    const raceIdMatch = firstHref.match(/race_id=(\d{12})/);
    const venueCode = raceIdMatch ? raceIdMatch[1].substring(4, 6) : "";

    const races: RaceListItem[] = [];

    $(block)
      .find("li")
      .each((_, li) => {
        const a = $(li).find("a[href*='race_id=']");
        if (!a.length) return;

        const href = a.attr("href") || "";
        const m = href.match(/race_id=(\d{12})/);
        if (!m) return;

        const raceId = m[1];
        const raceNumber = parseInt(raceId.substring(10, 12), 10);
        const text = a.text().trim();

        // テキストから情報を解析 "1R3歳以上障害未勝利10:05障275m"
        const timeMatch = text.match(/(\d{1,2}:\d{2})/);
        const startTime = timeMatch ? timeMatch[1] : "";

        // 距離・馬場
        const distMatch = text.match(/(芝|ダ|障)(\d+)m?/);
        const surface = distMatch
          ? distMatch[1] === "芝"
            ? "芝"
            : distMatch[1] === "ダ"
              ? "ダート"
              : "障害"
          : "";
        const distance = distMatch ? `${distMatch[2]}m` : "";

        // 頭数
        const numMatch = text.match(/(\d+)頭/);
        const numHorses = numMatch ? numMatch[1] : "";

        // レース名（R以降、時刻前まで）
        const nameMatch = text.match(/\d+R(.+?)(?:\d{1,2}:\d{2}|$)/);
        const raceName = nameMatch ? nameMatch[1].trim() : `${raceNumber}R`;

        races.push({
          raceId,
          raceNumber,
          raceName,
          startTime,
          distance,
          surface,
          numHorses,
        });
      });

    if (races.length > 0) {
      kaisaiList.push({ kaisaiName, venueCode, venueName, races });
    }
  });

  return kaisaiList;
}

async function scrapeShutuba(raceId: string): Promise<{ raceInfo: RaceInfo; horses: Horse[] }> {
  const url = `https://race.netkeiba.com/race/shutuba.html?race_id=${raceId}`;
  const html = await fetchHtml(url);
  const $ = cheerio.load(html);

  // ---- レース情報 ----
  const raceName = $(".RaceName").text().trim();
  const raceData01 = $(".RaceData01").text().trim().replace(/\s+/g, " ");
  const raceData02 = $(".RaceData02").text().trim().replace(/\s+/g, " ");

  // グレード
  let grade = "";
  if ($(".RaceName .Icon_GradeType1").length) grade = "G1";
  else if ($(".RaceName .Icon_GradeType2").length) grade = "G2";
  else if ($(".RaceName .Icon_GradeType3").length) grade = "G3";
  else if ($(".RaceName .Icon_GradeType5").length) grade = "OP";

  // 発走時刻
  const timeMatch = raceData01.match(/(\d{1,2}:\d{2})発走/);
  const startTime = timeMatch ? timeMatch[1] : "";

  // 距離・馬場・方向
  const distMatch = raceData01.match(/(芝|ダート|障害)(\d+)m?\s*\(([^)]+)\)/);
  const surface = distMatch ? distMatch[1] : "";
  const distance = distMatch ? `${distMatch[2]}m` : "";
  const direction = distMatch ? distMatch[3] : "";

  // 天候・馬場状態
  const weatherMatch = raceData01.match(/天候:(\S+)/);
  const weather = weatherMatch ? weatherMatch[1] : "";
  const condMatch = raceData01.match(/馬場:(\S+)/);
  const trackCondition = condMatch ? condMatch[1] : "";

  // 開催情報から日付・競馬場を取得
  const raceNumber = parseInt(raceId.substring(10, 12), 10);
  const year = raceId.substring(0, 4);

  // raceData02 から日付情報
  const dateMatch = raceData02.match(/(\d+)回(\S+?)(\d+)日目/);
  const venue = dateMatch ? dateMatch[2] : "";

  // kaisai_date は race_id から逆算不可（日次は開催日次であり日付ではない）
  // ページタイトルから取得
  const titleEl = $("title").text();
  const titleDateMatch = titleEl.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
  const date = titleDateMatch
    ? `${titleDateMatch[1]}-${titleDateMatch[2].padStart(2, "0")}-${titleDateMatch[3].padStart(2, "0")}`
    : "";

  const raceInfo: RaceInfo = {
    raceId,
    raceName,
    raceNumber,
    venue,
    date,
    startTime,
    distance,
    surface,
    direction,
    weather,
    trackCondition,
    grade,
    details: raceData02,
  };

  // ---- 出走馬リスト ----
  const horses: Horse[] = [];

  $("tr.HorseList").each((_, row) => {
    const tds = $(row).find("td");

    // 枠番クラスから枠番を取得 (Waku1 ~ Waku8)
    const wakuTd = tds.filter("[class*='Waku']").first();
    const wakuClass = wakuTd.attr("class") || "";
    const wakuMatch = wakuClass.match(/Waku(\d)/);
    const wakuNumber = wakuMatch ? parseInt(wakuMatch[1], 10) : 0;

    // 馬番クラスから馬番を取得 (Umaban1 ~ Umaban8)
    const umabanTd = tds.filter("[class*='Umaban']").first();
    const horseNumber = parseInt(umabanTd.text().trim(), 10) || 0;

    // 馬名
    const horseNameEl = $(row).find(".HorseName a");
    const horseName = horseNameEl.text().trim().replace(/\s+/g, "");
    const horseHref = horseNameEl.attr("href") || "";
    const horseIdMatch = horseHref.match(/horse\/(\w+)/);
    const horseId = horseIdMatch ? horseIdMatch[1] : "";

    // 性齢
    const bareiTd = $(row).find(".Barei");
    const bareiText = bareiTd.text().trim();
    const sexMatch = bareiText.match(/^([牡牝セ])/);
    const sex = sexMatch ? sexMatch[1] : "";
    const ageMatch = bareiText.match(/(\d+)$/);
    const age = ageMatch ? parseInt(ageMatch[1], 10) : 0;

    // 斤量（Barei以外の数値のみTxt_C）
    const weightTds = $(row).find("td.Txt_C").not(".Barei").not("[class*='Waku']").not("[class*='Umaban']").not(".Popular_Ninki");
    let weight = "";
    weightTds.each((_, td) => {
      const t = $(td).text().trim();
      if (/^\d+\.\d+$/.test(t)) {
        weight = t;
        return false; // break
      }
    });

    // 騎手
    const jockeyEl = $(row).find(".Jockey a");
    const jockey = jockeyEl.text().trim();
    const jockeyHref = jockeyEl.attr("href") || "";
    const jockeyIdMatch = jockeyHref.match(/jockey\/result\/recent\/(\w+)/);
    const jockeyId = jockeyIdMatch ? jockeyIdMatch[1] : "";

    // 厩舎
    const trainerEl = $(row).find(".Trainer a");
    const trainer = trainerEl.text().trim();
    const trainerHref = trainerEl.attr("href") || "";
    const trainerIdMatch = trainerHref.match(/trainer\/result\/recent\/(\w+)/);
    const trainerId = trainerIdMatch ? trainerIdMatch[1] : "";

    // 馬体重
    const weightTd = $(row).find(".Weight");
    const horseWeight = weightTd.text().trim().replace(/\s+/g, "");

    // オッズ
    const oddsTd = $(row).find(".Txt_R.Popular");
    const odds = oddsTd.text().trim();

    // 人気
    const popularTd = $(row).find(".Popular_Ninki");
    const popularity = popularTd.text().trim();

    if (horseName) {
      horses.push({
        wakuNumber,
        horseNumber,
        horseName,
        horseId,
        sex,
        age,
        weight,
        jockey,
        jockeyId,
        trainer,
        trainerId,
        horseWeight,
        odds,
        popularity,
      });
    }
  });

  return { raceInfo, horses };
}

// =============================================
// tRPC ルーター
// =============================================

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  keiba: router({
    // 指定日のレース一覧を取得
    getRaceList: publicProcedure
      .input(
        z.object({
          kaisaiDate: z.string().regex(/^\d{8}$/, "YYYYMMDD形式で入力してください"),
        })
      )
      .query(async ({ input }) => {
        const kaisaiList = await scrapeRaceList(input.kaisaiDate);
        return kaisaiList;
      }),

    // 指定race_idの出走表を取得
    getShutuba: publicProcedure
      .input(
        z.object({
          raceId: z.string().regex(/^\d{12}$/, "12桁のrace_idを入力してください"),
        })
      )
      .query(async ({ input }) => {
        const result = await scrapeShutuba(input.raceId);
        return result;
      }),
  }),
});

export type AppRouter = typeof appRouter;
