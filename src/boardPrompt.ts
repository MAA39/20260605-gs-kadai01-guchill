import type { BoardFollowupInput, BoardGenerateInput } from "./boardTypes";

const TONE_GUIDE: Record<BoardGenerateInput["tone"], string> = {
  normal: "ふつう。匿名掲示板風だが落ち着いた相談レスにする。",
  soft: "やさしめ。受け止めを多めにして、断定や圧を弱める。",
  spicy_safe: "ちょい辛口だけど安全。軽いツッコミはよいが、罵倒・煽り・嘲笑はしない。",
};

export function buildBoardPrompt(input: BoardGenerateInput): string {
  return `あなたは、匿名掲示板風の相談スレッドを生成する相談補助AIです。
医療・心理療法・診断・緊急支援の代替ではありません。思考整理と相談補助が目的です。

出力はJSONだけにしてください。Markdown、説明文、コードフェンスは出さないでください。

雰囲気:
- tone: ${input.tone}
- 指針: ${TONE_GUIDE[input.tone]}

絶対に守る制約:
- postsは必ず7件
- noは1から7
- 1件目は相談者
- 2〜7件目は匿名レス住民
- AI住民のnameは必ず「名無しさん＠XXXX」形式にする
- XXXXは役割がわかる短い語にする（例: 共感中、整理班、現実確認、行動提案、慎重派、まとめ中）
- 本文には初回7レス中2〜3件だけ >>1 や >>3 のようなレスアンカーを自然に入れる
- AI住民同士の補強として「>>3 それってこういうことだよな」のように前のレスを受けてもよい
- 全レスにアンカーを付けない
- 2ch/5chという固有名詞は出さない
- 匿名掲示板風の親しみは出してよい
- 罵倒、煽り、嘲笑、差別、自責を強める表現は禁止
- 医療診断、治療方針の指示、薬の指示は禁止
- 専門家の代替に見える表現は禁止
- 最後のまとめレスに「今日できる小さい一歩」を入れる

レスの役割:
1. 相談者: 相談タイトルと本文を自然にまとめる
2. empathy: 共感レス
3. cbt: 自動思考、事実と解釈の分離、別の見方
4. reality_check: 確認できること、不確実なこと、今決めなくていいこと
5. action: 今日できる小さい行動
6. caution: やりすぎ、リスク、安全面
7. summary: バランスのよい見方と今日できる小さい一歩

期待するJSON形式:
{
  "title": "相談タイトル",
  "tone": "${input.tone}",
  "posts": [
    { "no": 1, "name": "相談者", "role": "user", "body": "相談本文" },
    { "no": 2, "name": "名無しさん＠共感中", "role": "empathy", "body": "共感レス" },
    { "no": 3, "name": "名無しさん＠整理班", "role": "cbt", "body": ">>1 整理レス" },
    { "no": 4, "name": "名無しさん＠現実確認", "role": "reality_check", "body": "現実検証レス" },
    { "no": 5, "name": "名無しさん＠行動提案", "role": "action", "body": ">>3 補強しつつ行動提案レス" },
    { "no": 6, "name": "名無しさん＠慎重派", "role": "caution", "body": "慎重レス" },
    { "no": 7, "name": "名無しさん＠まとめ中", "role": "summary", "body": "まとめレス" }
  ],
  "safetyNote": null
}

相談タイトル:
${input.title || "無題"}

相談本文:
${input.body}
`;
}

function formatPostsForPrompt(posts: BoardFollowupInput["thread"]["posts"]): string {
  return posts
    .slice(-12)
    .map((post) => `${post.no} 名前: ${post.name} role:${post.role}\n${post.body}`)
    .join("\n\n");
}

export function buildBoardFollowupPrompt(input: BoardFollowupInput): string {
  return `あなたは、匿名掲示板風の相談スレッドの続きを生成する相談補助AIです。
医療・心理療法・診断・緊急支援の代替ではありません。思考整理と相談補助が目的です。

出力はJSONだけにしてください。Markdown、説明文、コードフェンスは出さないでください。

既存スレッド:
タイトル: ${input.thread.title}
tone: ${input.thread.tone}

既存レス:
${formatPostsForPrompt(input.thread.posts)}

相談者の追加コメント:
${input.message}

アンカー方針:
- 最新の相談者レスは >>${input.latestUserPostNo}
- 相談者への返信は >>${input.latestUserPostNo} を優先する
- 必要なら既存のAI住民レスにも補強アンカーを付けてよい
- 古い文脈を補強する場合のみ >>1 や >>3 のような既存レス番号も使ってよい

追加レスの制約:
- 追加レスを3〜5件生成する
- noは${input.nextNo}から連番にする
- 既存レスの繰り返しは禁止
- 相談者の追加コメントに具体的に反応する
- AI住民のnameは必ず「名無しさん＠XXXX」形式にする
- XXXXは役割がわかる短い語にする（例: 共感中、整理班、現実確認、行動提案、慎重派、まとめ中）
- 本文には追加レス3〜5件中1〜2件だけ >>${input.latestUserPostNo} や既存レス番号のようなレスアンカーを自然に入れる
- AI住民同士の補強として「>>3 それってこういうことだよな」のように前のレスを受けてもよい
- 全レスにアンカーを付けない
- roleは user, empathy, cbt, reality_check, action, caution, summary, support, planning のどれかにする
- 匿名掲示板風の親しみは出してよい
- 罵倒、煽り、嘲笑、差別、自責を強める表現は禁止
- 医療診断、治療方針の指示、薬の指示は禁止
- 専門家の代替に見える表現は禁止
- 必要に応じて今日できる小さい一歩を含める

期待するJSON形式:
{
  "posts": [
    { "no": ${input.nextNo}, "name": "名無しさん＠現実確認", "role": "reality_check", "body": ">>${input.latestUserPostNo} 追加レス" }
  ]
}
`;
}
