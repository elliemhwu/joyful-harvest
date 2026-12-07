# Joyful Harvest 歡呼收割

> 流淚撒種的，必歡呼收割。— 詩篇 126:5

An offline-first English study PWA: one paragraph a day — learn the cards (撒種),
read the paragraph with tap-to-explain help (閱讀), then self-check (檢測).
Spaced-repetition review (澆水複習) and exam review (單字總複習: tick several units and review all their
official words at once, grouped 課文 / 課外閱讀) on the side. On the home screen 課文 units come
first, then 課外閱讀; the tutor sets each unit's type.

Two quizzes draw from the official words and phrases of the units you tick (names and places such as
France or UNESCO are left out; tick 單字 and/or 片語):
- 單字抽考: one question type — 拼寫 (看中文拼英文, first and last letters shown; words only, phrases are
  never spelled), 英選中, 中選英, or 綜合 (a mix of the three) — and 10 / 20 / 30 questions or 全部.
- 綜合測驗: like a school quiz, 15 / 25 / 35 questions in sections (no plain word questions — those are
  單字抽考's): 單字變化 (past forms in two boxes, or a plural, plus picking the 中文 meaning; any part
  wrong makes the question wrong; only where the tutor entered forms), 例句挖空 (pick, of four, the word
  blanked out of its sentence; the wrong options are other words in the same form, e.g. all past
  tense), 片語填空 (pick the phrase blanked out of its sentence; the wrong options have as many words as
  there are blanks) and 段落排序 (put up to five sentences of a paragraph in order). Each item is asked once.
Blanks use the item's sentence in the reading (marked by the tutor), so its 中文 shows after answering;
an item that isn't marked anywhere falls back to its example, which has no 中文. After any four-option
question every option shows its meaning (中文 under English, English under 中文), and 段落排序 shows
every sentence's 中文. The results page shows the score and every wrong answer, retests just the wrong
ones, and can add them to 澆水複習. Question building is pure logic in `src/lib/quiz.ts`.

Every card review (撒種, 澆水複習, 官方重點, 單字總複習, 有點難) uses one flashcard mode modelled
on Quizlet's flashcards: the English term on the front (read aloud, just the term), tap to flip,
swipe right 知道了 / left 還在學習 (or use the buttons, or ← →), ↶ to undo, ▶ to auto-play, and ☆
to put a card on the unit's 有點難 pile. Cards still being learned come back round after round
until all are known. Settings: 中文 on the front, auto-read, shuffle. Spaced repetition runs
behind the scenes: known first time → Good, known after a miss → Hard (also onto 有點難),
still learning → Again.

## Run

```bash
npm install
npm run dev        # development
npm run build      # production build in dist/
npm run preview    # serve dist/ (service worker + offline)
npm test           # unit tests (Vitest): flashcard rounds and scheduling, reward goals, sorting
npm run e2e        # end-to-end (Playwright, phone-sized Chromium) against the dev server
```

The first `npm run e2e` on a machine needs `npx playwright install chromium`. The e2e tests
import `e2e/fixtures/lesson.json` (a tiny made-up unit) and stub tutor files, so they never
need `public/packs/` or an API key, and never publish anything.

## Tutor mode

Runs on your computer only. The API key stays in the local server and never reaches a phone.

1. Create a `.env` file in this folder with your key from console.anthropic.com:
   ```
   ANTHROPIC_API_KEY=sk-ant-...
   ```
2. `npm run tutor` (opens `/#tutor`). No key yet? `npm run tutor:mock` returns the sample unit, so you can try the flow.
3. **New unit from scans** → add PDFs/photos, marking each as textbook, unit vocabulary list or handbook
   → set the unit id and the student's level → **Organize with Claude** (Claude Opus 5.5, usually 1–4 minutes).
4. Review the draft: highlights preview, sentences and translations, cards, questions, words and grammar.
   Anything that would look wrong on the phone appears under "things to check". The draft is kept in the browser until you publish or discard it.
5. **Publish** writes the files below and bumps the version. **Download file** gives you a file to AirDrop or send by LINE.
6. **Rewards** lets you edit treats and theme unlocks and their goals, then publish.
7. **Delete** on a published unit removes it from `public/packs` on your computer. On a phone,
   the student removes it herself (Settings → 我的單元 → 移除), which also deletes its progress.

Phones get units and rewards only as files: tick units in the list and **Export** (optionally with
rewards) to get one file, or use **Download file** inside a unit. Send it by AirDrop or LINE, and the
student imports it in Settings → 匯入檔案, which adds everything in the file at once. Importing a newer file for the same unit replaces the old one.
Automatic updates will come back once there is an online database.

## Hosting (GitHub Pages)

The student app is live at **https://elliemhwu.github.io/joyful-harvest/**.
Every push to `main` rebuilds it (`.github/workflows/pages.yml`).

To install it on a phone, open that link once while online, then:
- **iPhone (Safari):** Share → Add to Home Screen. Open it from the home screen from then on.
- **Android (Chrome):** menu → Install app (or Add to Home screen).

After that it works offline.

> The repository is public. `public/packs` is git-ignored so units made from copyrighted
> textbook scans never get committed; share them as downloaded files instead.

## Content files

Everything the tutor controls is JSON in `public/` on your computer:

| File | What it is |
|---|---|
| `public/packs/index.json` | List of units and the rewards config, each with a `version` |
| `public/packs/<unit>.json` | A unit: words, phrases, grammar, paragraphs, questions |
| `public/config/rewards.json` | Your rewards and their goals |

`public/packs` stays on your computer (git-ignored). Publishing bumps the `version`;
phones get the files when the student imports them (Settings → 匯入檔案).

### Unit format

See `src/lib/types.ts` and `server/sample-unit.json` (a sample unit). Key ideas:

- `items` (word/phrase) and `grammar` are defined once per unit. `official: true` =
  highlighted by the textbook → always shown and included in exam review.
- `level` (1–6) is compared with the student's level slider; harder words get highlighted.
- Each sentence's `marks` link text to an item (`ref`). Marks may nest
  (`"felt nervous"` → grammar, `"nervous"` → word). Use `nth` for repeated text.
- `example` (items) and `examples` (grammar) each have their 中文 in `exampleZh` / `examplesZh` (same order).
  Cards show it under the example, and the quizzes show it after answering when the item isn't marked in
  the reading. The tutor editor has a column for it and the import validation flags examples without one.
- `zh` holds meanings only. Irregular forms go in `forms` (`"stole, stolen"`, `"pl. identities"`) and
  collocations, word parts or tips in `note`; grammar points can have a `note` memory tip.
  The card back shows them on their own small lines.
- `cards` per paragraph = the card order for that day's 撒種 step.
- `category` is `"textbook"` (課文, default) or `"magazine"` (課外閱讀). A magazine article that runs over several
  days is one unit; each paragraph can carry a `label` with its date (`"10.13"`).
- `questions` per paragraph is a bank of 10; each session quizzes 3 picked at random.

### Rewards

```json
{ "id": "r-cake", "title": "A piece of handmade cake", "icon": "cake", "kind": "tutor",
  "goal": { "type": "streak", "days": 7 }, "note": "Show this at your next lesson" }
```

- `kind`: `tutor` (a real-life coupon; you tap 老師確認兌換 on her phone when redeemed)
  or `theme` (unlocks `themeId`: `ocean`, `peach`, `lofi`).
- `goal.type`: `streak` (days), `paragraphs` (count),
  `wordsMastered` (count — cards remembered for a week or more), or
  `unitsComplete` (`category` + `count`): "finish the Nth 課文 unit" (`textbook`) or
  "finish N 課外閱讀 units" (`magazine`). It counts units, not specific ones, so the same
  rewards work for students on different units; textbook and magazine units count separately.
  The older `unitComplete` (unitId) still works and is read as the 1st textbook unit.
- Icons: `cake`, `cup`, `gift`, `star`, `palette`, `leaf`, `sprout`, `book`.

Streaks forgive one missed day per week, and rewards are for effort, never scores.

## Structure

```
src/lib/      types, db (IndexedDB via Dexie), srs (FSRS), flashcards (rounds, undo, grades), goals + progress
              (rewards), streak, sync, themes, speech; *.test.ts beside the code
src/screens/  Home, Session (cards → read → check), Flashcards, ReadView, Check, Review, Exam, Quiz, Rewards, Settings
e2e/          Playwright specs and fixtures
```

Every stored record is per-student, ready to sync to a real backend (e.g. Supabase) when accounts arrive.
