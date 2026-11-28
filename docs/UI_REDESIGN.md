# UI redesign — "Option B" (forest green)

The frontend was restyled to match the supplied Option B board and the low-fi wireframes.
All features, routes, API contracts, the database schema and the GitHub OAuth flow are unchanged;
backend changes are additive only (see bottom).

## Design system
- **Tokens** live in `frontend/app/globals.css` as CSS variables (`:root` = light, `.dark` = charcoal dark mode) and are
  mapped to Tailwind names in `tailwind.config.ts` (`bg-surface`, `text-muted`, `bg-primary`, `border-line` …).
  Core palette: primary `#2F7A4F`, primary-soft `#E4F0E8`, background `#F7F7F5`, surface `#FFFFFF`, text `#1A1A18`, muted `#6B6B66`, border `#DCDCD6`.
- **Fonts:** Inter (UI) and JetBrains Mono (headings, code, numbers), self-hosted through `@fontsource-variable/*`.
- **Dark mode:** `ThemeToggle` + a tiny script in `app/layout.tsx` (no flash; follows the OS until you choose; saved in `localStorage`).
- **Components:** `components/ui/` — Button, IconButton, Card, Badge/StatusBadge/Chip, SearchField/Dropdown/TextField, Tabs (arrow-key support),
  Modal (Esc, focus trap), Tooltip, Spinner/Skeleton/EmptyState/ErrorState, Toast, Avatar, Table.
  `components/layout/` — Sidebar, PageHeader. `components/pr/` — PRTable, ChangedFiles, DiffViewer, FindingsPanel, AISummaryPanel.

## Screens
| Route | Screen |
|---|---|
| `/login` | Landing + GitHub sign-in (same OAuth URL as before) |
| `/dashboard` | **Pull Requests** — all connected repos merged, search, repo filter, All/Analyzing/Findings/Passed tabs, pagination (10/page), Sync, Connect Repository |
| `/dashboard/repositories` | **Repositories** — owner, webhook status, default branch, last sync, details |
| `/dashboard/repositories/[id]` | Repository detail — health score, PRs by state, Sync from GitHub |
| `/dashboard/repositories/[id]/prs/[n]` | **PR Analysis** — changed files · diff viewer · findings (Blocking / Warning / Suggestion); tabs on small screens |
| `/dashboard/rules` | **Rules & Policies** — read-only list of the built-in checks |
| `/dashboard/insights`, `/dashboard/settings` | Existing screens, restyled (Insights is an extra sidebar item so the feature stays reachable) |

## How things are derived (no invented data)
- **Status badge:** Analyzing = analysis pending/running · Blocking = any critical/error finding · Findings = only warning/info findings ·
  Passed = completed with no findings · Failed · Not analyzed.
- **Finding groups:** critical + error → Blocking, warning → Warning, info → Suggestion.
- **Updated** column: the backend has no `updated_at` for PRs, so this is the latest of created / merged / analysis time.
- **Pull Requests page:** there is no "all PRs" endpoint, so the page loads each connected repo's PRs (up to 100 each) and merges them in the browser.

## Backend changes (additive only)
- `GET /repos/{id}/prs/{n}/diff` — live diff from GitHub, parsed into files/hunks/lines with old+new line numbers (capped at 6,000 lines).
- `finding_counts` on each PR's `latest_analysis` (one grouped query).
- `last_synced_at` on repository responses.

## Known limitations
- **Comment on PR** is shown disabled: there is no endpoint to post PR comments (the GitHub check run is still posted automatically).
- **Rules & Policies** is read-only; there is no rules API.
- Diff viewer has no syntax highlighting (keeps the bundle small).
- Avatars come from `github.com/<login>.png`; they fall back to initials if GitHub is unreachable.
