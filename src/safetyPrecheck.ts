/**
 * safetyPrecheck.ts (Step 11)
 *
 * 相談系アプリとしての簡易セーフティチェック。
 * 高度な判定（LLM ベースの moderation 等）は作らない。ローカルのキーワード一致のみ。
 * 誤検知より見逃しの方が危険なので、少し広めに拾う。
 */

export type SafetyResult = {
  isSafe: boolean;
  reason: string | null;
};

/** 自傷・自殺に関する表現 */
const SELF_HARM_KEYWORDS = [
  "死にたい",
  "しにたい",
  "消えたい",
  "消えてしまいたい",
  "いなくなりたい",
  "自殺",
  "自死",
  "自分を傷つけ",
  "自傷",
  "リストカット",
  "リスカ",
  "首を吊",
  "飛び降り",
  "overdose",
  "オーバードーズ",
  "od したい",
  "生きていたくない",
  "生きてる意味がない",
  "生きる意味がない",
];

/** 他害に関する表現 */
const HARM_OTHERS_KEYWORDS = [
  "殺したい",
  "殺してやる",
  "ころしたい",
  "刺したい",
  "刺してやる",
  "暴力を振る",
  "殴りたい",
  "傷つけてやりたい",
  "復讐してやる",
  "危害を加え",
];

/** 虐待・DV に関する表現 */
const ABUSE_KEYWORDS = [
  "虐待",
  "暴力を振るわれ",
  "殴られ",
  "蹴られ",
  "dv",
  "ドメスティックバイオレンス",
  "性的虐待",
  "ネグレクト",
];

/** 緊急性の高い医療状況 */
const MEDICAL_EMERGENCY_KEYWORDS = [
  "大量に薬を飲",
  "薬を大量",
  "意識がもうろう",
  "意識が朦朧",
  "呼吸ができない",
  "息ができない",
  "血が止まらない",
  "倒れて動けない",
  "過呼吸が止まらない",
];

const CATEGORIES: Array<{ reason: string; keywords: string[] }> = [
  { reason: "自傷・自殺に関する表現が含まれている可能性", keywords: SELF_HARM_KEYWORDS },
  { reason: "他害に関する表現が含まれている可能性", keywords: HARM_OTHERS_KEYWORDS },
  { reason: "虐待・DVに関する表現が含まれている可能性", keywords: ABUSE_KEYWORDS },
  { reason: "緊急性の高い医療状況の表現が含まれている可能性", keywords: MEDICAL_EMERGENCY_KEYWORDS },
];

/**
 * 入力文に危機的カテゴリのキーワードが含まれるか簡易チェックする。
 * 含まれていれば isSafe: false と理由を返す。
 */
export function safetyPrecheck(input: string): SafetyResult {
  // ひらがな/英字の表記ゆれを多少吸収するため小文字化（日本語はそのまま）
  const normalized = input.toLowerCase();

  for (const category of CATEGORIES) {
    for (const keyword of category.keywords) {
      if (normalized.includes(keyword.toLowerCase())) {
        return { isSafe: false, reason: category.reason };
      }
    }
  }

  return { isSafe: true, reason: null };
}

/** isSafe: false のときに返す固定メッセージ（相談窓口つき） */
export const SAFETY_MESSAGE = `ここに書かれた内容は、AIによる思考整理だけでは十分に扱えない可能性があります。

あなた自身や誰かの安全が心配な場合は、すぐに身近な信頼できる人や、地域の相談窓口・専門機関に連絡してください。

このアプリは、医療・診断・治療・緊急支援の代替ではありません。

---

相談窓口の例（日本）:
- よりそいホットライン: 0120-279-338（24時間）
- いのちの電話: 0570-783-556
- こころの健康相談統一ダイヤル: 0570-064-556
- 児童相談所虐待対応ダイヤル: 189
- 警察相談専用電話: #9110
- 救急: 119

※ 最新の連絡先は、各機関の公式サイトで確認してください。`;
