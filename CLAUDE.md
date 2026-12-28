# DocHUB (DataSheet Pro) — notes for AI agents

## Deploy = `git pull` (always ship a build)

The production server (Windows, PM2 `ecosystem.production.config.js`) only runs `git pull`. It does **not** build.
So every change must include the build output:

```
cd client && npm run build      # → client/dist (tsc --noEmit + vite build)
cd ../server && npm run build   # → server/dist (tsc)
git add -A client/dist server/dist
```

- Commit `client/dist` and `server/dist` together with the source change, every time either side changes.
- PM2 watches `server/dist` and `database/` and restarts `dochub` ~4 s after a pull; the web app (`client/dist`) needs no restart.
- If a change adds or upgrades a dependency in `server/package.json`, tell the user to run `npm ci` in `server` once (dist alone is not enough).
- Database changes: add an idempotent `database/NN_*.sql` (applied automatically at start-up). Never drop or rewrite existing data.
- Data that must appear on every server: `database/seed/*.sql` (see Data below).

## Data

The GitHub repository is **public**. Never commit company data (Excel files, notes, product codes, passwords, `.env`).
Import scripts read the company's files on the server at run time (see `server/scripts/seedQualityHighlight.ts`).

Exceptions, decided by the owner: the Quality Highlight master data (`database/seed/quality_highlight_rev9.sql` + pictures in
`database/seed/files`) and the Metal Detector program / sensitivity tables + form F3QCPF06 (`database/seed/metal_detector_f3qcpf06.sql`)
are published as start-up seeds, and so is the Metal Detector problem log F3QCPP28 (`metal_detector_record_problem.sql`, owner's
request 2026-11), and the bone check log F3QCPF51 (`bone_f3qcpf51.sql` + `bone_f3qcpf51_data.sql`, a compact data seed written by
`server/scripts/buildBone.ts --data-sql`). The empty Quality Highlight - Incoming file + dashboard (`quality_highlight_incoming.sql`)
is a structure-only seed (no data). So is DelayHUB's Delay report `delay_report_f3pfpf67.sql` (its rows come every day from
DelayHUB through the connector set up from `.env`, docs/DELAY_REPORT.md). The RFT IR logs of 2026 (months 1–11:
IR LINE PF1/PF2, IR Load, IR ปิดฉลาก — `database/seed/rft_ir_2026_*.sql`, one seed per monthly file, owner's request 2026-12-15)
are published as seeds too; they were generated once from the factory's Excel files. `rft_ir_2026_pbi_missing.sql` adds the 161 IR LINE rows of 2026 (mostly the TNVS Seal sheet of PF1 05/07) that only the
owner's Power BI report RFT_Report_ITC-SK_11 had (owner's request 2026-12-15); it skips IRs already in the sheet. Then `rft_ir_2026_pbi_replace_{1_line,2_label,3_load}_*.sql` (owner's request 2026-12-15;
step `_0_hide` first, then the inserts 400 rows a seed) hide every NRFT = Y row of those 2026 files (soft delete) and insert Power BI's NRFT rows of 2026-01..11 instead, so the NRFT totals equal Power BI; NRFT = N rows stay. `rft_ir_2026_pbi_replace_4_fix.sql` then corrects them (L-WH-A440/26 → N, 8 repeated IRs of NRFT2024-10, 35 rows of
NRFT2026-10-PF1 whose columns were shifted). `rft_ir_2026_pbi_replace_5_fix2.sql` (owner's answers): ปิดฉลาก March / October back to the Excel rows,
June ปิดฉลาก / Load from the files the owner sent (T-WH-A580–A654 / L-WH-A267–A363), identical repeated IRs hidden. `rft_sap_2026_zz_date_from_batch.sql` sets SAP's swapped Date of Manufacture from the batch code. So are the SAP goods receipts of 2026 (`rft_sap_2026_*.sql`, months 1–11,
split in parts of 4000 rows to stay under the 120 s request timeout) and the settings file RFT ตั้งค่า + its sheet "SAP Line"
(`rft_00_settings.sql`: batch digit 6 + plant + PKG → line, used by the per-line %RFT page). Do not add other company data there without the owner asking for it.

- `database/seed/*.sql` run after the server is listening (in the background, so large data seeds never keep the web down), once per
  database (`AppliedSeeds`), each in its own transaction, on their own connection with a 15 min request timeout (logged with its time); a failing seed is logged and the server still starts (`applySeeds` in `server/src/scripts/migrate.ts`).
- RFT Report: the monthly data-entry files of every year up to 2030 are copied at start-up from the year already there (`modules/rft/years.ts`, structure only, skips names that exist).
- RFT Report: `RFT Report ITC-SK / SAP Raw / <ปี> / <เดือน> / SAP Raw <ปี>-<MM>` (made at start-up to 2030, `modules/rft/sapRaw.ts`) takes the SAP export as it is (20 columns); line / shift / plant / PKG are worked out when it is read (`sapRawPlan.ts`, docs/RFT_SAP_RAW.md). Structure only — the owner's SAP rows are not in the repo.
- RFT Report: `ยอดผลิตรายวัน F3QCPF02 / <ปี> / <เดือน> / <MM>-<ปี>` (`modules/rft/f3Daily.ts`) is the daily production of %RFT. Files from 01-2027 have the form of rev.2 (36 columns as the Excel + its PDF, `f3Template.ts`);
  2026 keeps the old 37 columns. Rev.2 has no Plant column: PF1 / PF2 comes from the LINE in the file `Line / PKG` (`report.ts › enrich`). Month files made earlier with the old form are changed once at start-up, columns renamed in place, nothing erased.
- RFT Report: the daily production files (PF1 / PF2) are pulled from the OneDrive / SharePoint folders the owner names, every day (`modules/rft/sync.ts`, page button "ดึงยอดผลิตจาก OneDrive", docs/RFT_ONEDRIVE.md). No company data or links in the repo: the links and the Microsoft sign-in live in `SystemSettings` (encrypted).
- Seeds are generated, not hand-written: `server/scripts/exportSeedSql.ts --file-id <id>` dumps one file (sheets, rows,
  cells, history, revisions, dashboards) from a test database. Keep its ids; it re-credits rows to the target's first admin.
- Changing a seed that already ran does nothing on existing databases: ship new data under a new file name.

- F3QCRM02 cold room temperatures (`modules/coldRoom`, docs/COLD_ROOM.md): the server reads the XWEB every 5 minutes, writes one row per room every 4 hours into a file per month and judges
  readings over the target from the graph (defrost / real). Folder and files are made in code at start-up (structure only). Rooms, targets, names: page `/cold-room` › ตั้งค่า (`SystemSettings`).

## Checks before pushing

- `cd server && npm test` (node:test, `src/**/*.test.ts`) and `npm run build`
- `cd client && npm run build`
- UI text is Thai; the users work on phones on the production floor — check phone widths too.

## UI rules

- Dialogs (`components/ui/Modal.tsx`) close only from their own buttons (✕ / ยกเลิก …): no backdrop tap, no Esc. Do not bring those back.
- Dashboard `LayOut` (widget `layout3d`, the moving 3D model of the factory): read docs/layout.md first. Rooms, walls, doors and machine
  positions are the owner's: do not move them unasked. The model files live in `server/assets/layout3d` (signed-in users only), never in `client/public`.
- The in-app manual (`/guide`, docs/GUIDE.md) is generated from the real UI: after a UI change that a guide shows, re-run
  `client/scripts/guide/capture.cjs` (demo database only) and commit `client/public/guide`.
- A select column can take its options from another sheet (`validation.lookup` sheet/column, optional parent filter) or from the
  users' names (`validation.lookup.users.tag`). Lines of a header row are entered by scanning or with a form (`settings.lines.entry`).
- Code that runs inside a transaction (e.g. `registerAfterSheetCopied` hooks) must pass `tx` to every query: a query outside the
  transaction waits for the rows that transaction has just written (union sheets used to hang 120 s this way).
- Access = own grants + grants to the user's tags (`FileTagAccess` / `FolderTagAccess`), capped by role (`shared/permissions.ts`).
  Read tag memberships through the view `UserTagsAll` (adds the system tag All = everyone, which has no `UserTags` rows); write to `UserTags`.
- Roles: viewer < user < master < admin < root. Use `isAdminRole()` (admin or root) instead of `role === 'admin'`; `requireRole` lets root through.
  Only a root gives the root role or edits a root account. The root account is created at start-up (`scripts/rootAccount.ts`), never in the repo.
- Pages of the left bar are listed in `server/src/modules/pageAccess/registry.ts` and `client/src/lib/pages.tsx` (same keys); a new page needs
  both, plus `RequirePage` in `App.tsx` (and `requirePage(key)` on its API when anyone may be given it). See docs/NEWS_TAGS_ROOT.md.
- E-mail is optional (`Users.email` may be NULL): never assume it is there.
- Files have a document type (`Files.doc_type`: master_data | record | NULL). Revisions also freeze the sheet's format; a `record` (form)
  issues format-only revisions. A typed file gets a first Rev automatically. See docs/NEWS_TAGS_ROOT.md → ประเภทเอกสารและ Rev.
- A dashboard opens with its date filters (slicers in "date" mode) set to today (`lib/today.ts`, applied in the same render as the widgets so the first query is already the small one) — never load a whole history on open. A slicer opts out with `config.defaultToday = false`; a presentation (`?present=1`) keeps all data or its own `pf` period.
- The dashboard on phones (stacked layout) brings font sizes down (`phoneSized`); keep inputs at 16 px or iPhone zooms in.
