# Joyful Harvest 歡呼收割

> 流淚撒種的，必歡呼收割。— 詩篇 126:5

An offline-first English study PWA. Each unit's day is one paragraph in four steps, in any order
except that 檢測 comes after reading: 單字 (flashcards of the paragraph's words and phrases), 文法 (the
paragraph's grammar points, each explained and then drilled with school-style four-option questions),
閱讀 (the paragraph with tap-to-explain help) and 檢測 (a self-check). The tutor sets each unit's
type, 課文 or 課外閱讀.

The home screen has three pages, by when she needs them: 每天 (每日單字, 每日文法, 每日快讀), 課程 (one line per unit;
each opens its own page with the paragraphs, 直接挑戰, 整篇閱讀測驗, 考試重點 and 生難字) and 測驗 (單字總複習,
文法總複習, 模擬小考):
- 每日單字: about 12 cards from every unit, 課文 and 課外閱讀 (official words and words from her level up,
  names left out). Due cards come first, then 生難字, then words not seen yet, then the rest at random.
- 每日文法: about 12 grammar drills from every unit, at most two per point. Drills missed last time come
  first, then points she often misses, then drills not tried yet. Each answer shows why, and the 中文.
- 每日快讀 (beta): one paragraph, studied before or not (no longer than 快讀長度 in 設定), read three times against the
  clock: once cold, then study mode (tap words, 中文, read aloud, word cards), then twice more. Questions follow the
  first and last reading. Shows words per minute each time; a run counts in her history only if at least
  half the answers are right. Logic in `src/lib/speed.ts`.
- 單字總複習: tick 課文 units and review all their official words and phrases at once.
- 文法總複習: tick 課文 units and go through their grammar points: explanation, then drills.
- 課外閱讀 sections start with 閱讀 → 檢測, then 單字 → 文法; she can then read and be tested again. The
  last section also opens 整篇閱讀測驗.
- 整篇閱讀測驗: on the page of any unit with reading questions. Answer them like a test, hand in and see
  every answer explained, then read the article in the reading view, then review its key words and grammar.
  The best score is kept.
- 模擬小考: a paper in the 段考's sections — 字彙題, 文法選擇, 綜合測驗 (passages with 5 blanks each),
  文意選填 (30 and 40 minutes; one shared word list), 篇章結構 and 閱讀測驗 — sized for 20, 30 or 40
  minutes, timed (hands itself in when time is up) or not, over any 課文 and 課外閱讀 units. The results
  show each section's score and every answer with its explanation and 中文; missed words go onto 生難字
  and grammar answers count towards 每日文法. Paper building is pure logic in `src/lib/practice.ts`.

Every card review (單字, 每日單字, 考試重點, 單字總複習, 生難字) uses one flashcard mode modelled
on Quizlet's flashcards: the English term on the front (read aloud, just the term), tap to flip,
swipe right 知道了 / left 還在學習 (or use the buttons, or ← →), ↶ to undo, ▶ to auto-play, and ☆
to put a card on the unit's 生難字 pile. Cards still being learned come back round after round
until all are known. Settings: 中文 on the front, auto-read, shuffle. Spaced repetition runs
behind the scenes: known first time → Good, known after a miss → Hard (also onto 生難字),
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
6. **Rewards** lets you edit treats and their goals, then publish. Every theme is open in 設定, so no reward unlocks one.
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
- `level` (1–6) is compared with the student's level slider: words at her level and harder are highlighted
  and become the section's cards (level 1 gives the most cards). 考試重點 always count.
- Each sentence's `marks` link text to an item (`ref`). Marks may nest
  (`"felt nervous"` → grammar, `"nervous"` → word). Use `nth` for repeated text.
- `example` (items) and `examples` (grammar) each have their 中文 in `exampleZh` / `examplesZh` (same order).
  Cards show it under the example, and the quizzes show it after answering when the item isn't marked in
  the reading. The tutor editor has a column for it and the import validation flags examples without one.
- `zh` holds meanings only. Irregular forms go in `forms` (`"stole, stolen"`, `"pl. identities"`) and
  collocations, word parts or tips in `note`; grammar points can have a `note` memory tip.
  The card back shows them on their own small lines.
- `cards` per paragraph = the card order for that section's 單字 step.
- `flow` is `"learn"` (default: learn first — 單字 → 文法 → 閱讀 → 檢測 — so the questions go smoothly) or
  `"challenge"` (直接挑戰: the unit's grammar drills and reading questions first, as a challenge, then back to
  learn the grammar she missed and read the text). Challenge units are listed after the others; their page has a 直接挑戰 button with the best score.
- `category` is `"textbook"` (課文, default) or `"magazine"` (課外閱讀). A magazine article that runs over several
  days is one unit; each paragraph can carry a `label` with its date (`"10.13"`).
- `questions` per paragraph is a bank of 10; each session quizzes 3 picked at random.
- `drills` per grammar point: 4–6 exam-style questions `{ id, prompt, options, answer, explain?, zh? }`.
  The prompt has a `___` blank, there are exactly 4 options and `answer` is the right option's index.
  They feed the 文法 step, 每日文法, 文法總複習 and 模擬小考's 文法選擇.
- `reading` per unit: reading-comprehension questions on the whole text, in the same shape without the blank
  (best title, details, NOT, inference, a word in context, purpose, reference). They feed 整篇閱讀測驗 and
  模擬小考's 閱讀測驗. The import validation flags questions without 4 different options or a valid answer.

### Rewards

```json
{ "id": "r-cake", "title": "A piece of handmade cake", "icon": "cake", "kind": "tutor",
  "goal": { "type": "streak", "days": 7 }, "note": "Show this at your next lesson" }
```

- `kind`: `tutor` (a real-life coupon; you tap 老師確認兌換 on her phone when redeemed). Older configs may
  have `theme` rewards; they no longer unlock anything, because every theme is open.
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
src/lib/      types, db (IndexedDB via Dexie), srs (FSRS), flashcards (rounds, undo, grades), quiz (question
              building), practice (daily picks, 模擬小考 papers), goals + progress (rewards), streak, sync,
              themes, speech; *.test.ts beside the code
src/screens/  Home, Session (課文: 單字 → 文法 → 閱讀 → 檢測; 課外閱讀: 閱讀 → 檢測 → 單字 → 文法), Flashcards, Grammar (drills, 文法總複習), Daily
              (每日單字, 每日文法), ReadingPractice, MockExam, ReadView, Check, Exam, Rewards, Settings
e2e/          Playwright specs and fixtures
```

Every stored record is per-student, ready to sync to a real backend (e.g. Supabase) when accounts arrive.
