# AriaScore Practice System — Living Design Document

**Status:** Practice MVP and mockup-led UI refinement implemented; device validation pending
**Last reviewed:** 2026-12-21
**Target:** AriaScore 2.x, following the musical utilities preview  
**Scope:** Product design, data model, scheduling, reader integration and delivery roadmap.

This document is the working specification for the Practice section. It records the current design direction, not a commitment to an exact implementation. Amend it as decisions are made, experiments are evaluated and features ship.

## 1. Product intent

Practice is the next major functional pillar after Library, Setlists and Reader. It should be a workflow for developing and maintaining repertoire, not merely a dashboard of historical statistics.

- **Library:** Organise scores and their descriptive metadata.
- **Setlists:** Prepare services, rehearsals and performances.
- **Reader:** Read, annotate and interact with scores.
- **Practice:** Learn, consolidate, refine and maintain repertoire.

The system should answer: What should I practise today? Which passages or parts need attention? Which pieces risk deteriorating? What progress have I made?

The existing reader, keyboard, metronome, pitch reference, tuner and score audio recording/playback should be reused wherever appropriate. Practice should work for pianists, organists, singers, choir directors and other musicians without requiring an instrument-specific practice engine.

## 2. Design principles

- Bibliographic metadata describes the score; practice metadata describes the player's relationship with it.
- Difficulty, proficiency, priority and personal preference are distinct. A difficult piece may be mastered; an easy one may be unfamiliar. A favourite score need not be urgent.
- Difficulty is subjective and may change with experience. Allow unrated/unknown values rather than treating missing data as easy.
- The unit of scheduling is a **practice target**, not necessarily an entire score.
- Whole-score practice is the default. Passage-level and part-level tracking are opt-in; do not burden simple repertoire with unnecessary setup.
- Individual parts and their combinations are independent skills. Mastery of separate hands does not imply mastery of hands together.
- The scheduler provides explainable recommendations, not mandatory instructions. Manual practice, rescheduling, deferral and phase overrides remain available.
- Preserve historical observations separately from mutable estimates. Avoid implying objective accuracy from self-reported ratings.
- Local-first operation, transactional persistence, accessibility and backup integrity are requirements.

## 3. Practice experience

### Dashboard

The Practice section should expose today's due targets, active repertoire, upcoming deadlines, daily time goal and recent practice. Each recommendation should show the score, target passage/parts, phase, perceived difficulty, current proficiency, proposed duration and reason for recommendation (e.g. overdue, weak pedals, approaching performance).

Suggested primary navigation: Today / Repertoire / History. Schedule and Practice settings are secondary destinations. The previously generated dashboard, score profile, planned-session, completion and contextual reader mockups selected by the user on 2026-12-17 are the visual design references. The following written specifications preserve their key characteristics; the original screenshot files are not embedded in this document.

### Visual design direction

Use the existing AriaScore theme tokens and components rather than hard-coded dark-only colours. In dark mode, preserve the reference designs' black/charcoal surfaces, white primary text, muted grey secondary text, blue action and progress accents, rounded cards, restrained borders, clear headings and generous spacing. Use semantic warning/error/success colours sparingly. Provide equivalent light-mode contrast, responsive tablet layouts, accessible touch targets and textual alternatives to charts and progress indicators. Avoid dense tables, excessive chips, and permanent reader chrome. Dashboard cards must be driven by persisted data, with meaningful empty/loading/error states rather than sample statistics.

### Page set and navigation

| Page | Primary content and actions |
| --- | --- |
| Practice / Today | Three compact summary cards: due today, active pieces, time practised this week; today's recommendations; prominent Start Practice Session action; weekly activity chart; links to schedule and settings. |
| Repertoire | Search/filter/sort active and archived scores; show title, composer, phase, due status and next review; add from Library; open score profile or practise directly. |
| Score practice profile | Score identity, phase, difficulty, proficiency, priority, optional performance deadline; whole-score and granular practice targets; recent sessions; add target and start practice actions. |
| Practice target editor | Named passage, inclusive PDF page range, optional measure labels, musical parts/combination, phase, ratings and tempo goals; whole-score default. |
| Practice session planner | Named reusable routine or one-off plan, ordered activities and planned minutes; add/reorder/remove score targets or freeform exercises; show planned total and completion count. |
| Active session | Current activity, active elapsed time, planned duration, pause/resume, complete and skip; open existing Reader for score activities; standalone timer for freeform activities. |
| Complete Practice / review | Score/activity identity, actual active duration, concise outcome choices, optional notes and achieved tempo, suggested next practice with override; explicit save. |
| History / session detail | Chronological sessions, duration, activities, outcomes and notes; distinguish completed, partial and abandoned sessions; inspect historical assessments. |
| Schedule / Practice settings | Due and upcoming targets, manual rescheduling, daily goal, configurable general practice reminders; richer calendar and analytics deferred. |

### Dashboard card composition

Each recommended score/target card shows title, composer when available, passage/parts when relevant, due or overdue status, planned minutes, a concise scheduling reason and a direct play action. Show proficiency/phase as a readable label; any bar must represent a clearly labelled self-assessed ordinal proficiency or actual measurable completion, not fabricated percentage mastery. Unknown proficiency is unrated, not zero. Multiple targets for one piece may be grouped without hiding urgent passages. The activity chart shows actual active practice minutes by local calendar day, with no double-counting across overlapping targets. Distinguish number of due targets from number of active scores; if the dashboard counts targets, label that explicitly. Daily goal may appear alongside the weekly summary where space permits.

### Score profile and target cards

Use the selected Prelude and Fugue mockup as a layout reference: learning stage near the score heading, followed by named targets such as Prelude (pages 1–2), Fugue exposition (page 3), Pedal passage (pages 4–5), and Final section (page 6). Each card shows range, parts, phase/proficiency, next review and a start action. Add Practice Target is a visible action after the list. The percentages in the mockup are illustrative only; use the ordinal proficiency scale and labelled bars without asserting objective accuracy. Keep score identity and bibliographic editing separate from personal practice records.

### Planned sessions and routines

A setlist represents what the musician intends to perform; a practice plan represents what the musician intends to work on. Preserve this distinction. A reusable plan is separate from an executed session and may contain freeform activities without a PDF or scheduled target. Example: Saturday Organ Practice — 60 minutes, comprising warm-up/pedal exercises (10), Bach prelude and fugue (20), Advent chorale prelude (15), Sunday hymns (10), and sight-reading (5). Show completed activity count, actual active minutes versus planned minutes, and per-activity start controls. Starting an activity does not mark it complete; skipping or abandoning must remain distinct from successful review. Snapshot the ordered plan when a session begins so later edits do not rewrite history. Allow ad hoc sessions and avoid requiring a routine for simple whole-score practice.

### Review presentation

The selected Complete Practice mockup uses four low-friction outcomes: Again (significant difficulties), Hard (inconsistent execution), Good (satisfactory progress), Easy (confident execution). Prefer these labels in the initial review UI; the underlying mapping to the proposed quality scale and interval factors remains an explicit open decision, not a silent conversion. Display the actual elapsed practice time, optional notes, suggested next review date/interval, and allow manual override. Do not advance mastery or schedule a successful review solely because the timer ended. Freeform activities can be logged without a repertoire outcome or next review.

### Reminders

Provide configurable general practice reminders, rather than defaulting to a notification for each due piece. Allow disabling reminders and choosing a time; notification delivery and any native permission/build requirements must be validated separately. Reminders are not required for the first local MVP.

### Repertoire

Allow a score to enter or leave active practice independently of its presence in the Library. Support searching, filtering by phase or priority, sorting by due date and manually starting any target. Archiving a practice target should not delete the score or its historical sessions.

### Session workflow

1. Choose a recommended target, a score, or an existing practice plan; optionally set a time/tempo goal.
2. Open the existing reader at the relevant page or range, with musical utilities available.
3. Track active elapsed practice time, excluding explicit pauses; allow switching targets within a session.
4. Record notes, optionally associate an audio recording, and log achieved tempo where useful.
5. On completion, solicit a lightweight self-assessment and optionally adjust proficiency, difficulty or phase.
6. Save the session and update the target's schedule atomically; show the proposed next review and allow override.

Support ad hoc practice without requiring a plan. A cancelled or interrupted session must not silently count as a successful review. Define handling of backgrounding, crashes and abandoned sessions before shipping.

### Implemented refinement (feature/practice)

- Today, Repertoire and History use segmented navigation. Today shows three persisted-data summaries, a local daily goal, a schedule sheet and a seven-day activity chart. Proficiency is explicitly self-rated; unrated targets are not shown as zero mastery.
- Repertoire groups practice targets under each score and offers a searchable, thumbnail-based local Library picker. Profiles group sibling targets and separate learning, scheduling and performance settings. Passage creation and calendar date selection are modal.
- Today's practice session is a local, per-day editable queue of score targets with planned durations, ordering, skipping and completion derived from the actual session IDs rather than a start-button tap. The goal and daily queue are device-local preferences; reusable routines, freeform activity timing, notifications and backup of queue/goal preferences remain future work.
- Review displays descriptive outcome ratings and previews the existing scheduler, including deadline and explicit date overrides. Overrides are committed transactionally with the review. The Reader auto-starts on initial practice entry and pauses when unfocused or backgrounded; switching a timed target requires reviewing or discarding it first, preserving the existing one-pending-session invariant.
- The practice dock exposes a user-invoked metronome starting tempo (75% of goal for new targets, or the last measured tempo plus 5 BPM after Good/Easy), capped at goal. This is an editable suggestion, not a measured proficiency or mandatory progression.

## 4. Ratings and practice state

Proposed ordinal scales (labels and granularity remain adjustable):

| Dimension | Scale | Interpretation |
| --- | --- | --- |
| Perceived difficulty | 1–5, nullable | Very easy to very difficult for this player |
| Proficiency | 1–5, nullable | Unfamiliar, emerging, developing, reliable, mastered |
| Priority | Low/normal/high or 1–5 | User-assigned importance; independent of difficulty |
| Session quality | 1–5, nullable | Very poor, difficult, satisfactory, good, excellent |
| Personal rating | Optional, separate | Preference or appreciation; not a mastery measure |

Other useful fields: target performance date, target tempo, current comfortable tempo, last practice, next review, current interval, active/archive status and notes.

Score-level difficulty may provide a default for new targets. Target-specific difficulty takes precedence. Changes to difficulty should influence future recommendations without rewriting past observations.

## 5. Learning phases

| Phase | Meaning | Typical emphasis |
| --- | --- | --- |
| Exploration | First reading and orientation | Identify challenges, establish parts and passages |
| Acquisition | Learning the material | Notes, rhythms, fingering, pedal work, individual parts |
| Consolidation | Establishing fluency | Connecting sections and coordinating combinations |
| Refinement | Developing musical execution | Tempo, articulation, dynamics, interpretation |
| Performance-ready | Reliable execution in intended conditions | Full runs, continuity, confidence |
| Maintenance | Retaining learned repertoire | Periodic revision and targeted recovery |

Phases are not irreversible. A previously mastered work may return to consolidation or acquisition after a lapse. Avoid automatic promotion solely on elapsed time or number of sessions. Use repeatable evidence (self-assessment, achieved goals and demonstrated fluency) with explicit user control. Define promotion/regression criteria after initial testing.

## 6. Practice targets: passage × musical parts

A target is a score plus an optional passage and a selected part combination. The default is the full score with all parts. A passage can be identified by inclusive PDF page range, optional measure labels and a user-friendly name; measure references are descriptive unless structured score data becomes available. Reuse reader page-range concepts where appropriate, but do not require a bookmark or mutate performance setlist ranges.

### Part configurations

| Template | Possible targets |
| --- | --- |
| Piano | Right hand; left hand; hands together |
| Organ | Right hand; left hand; pedals; manuals together; right hand + pedals; left hand + pedals; all together |
| Choral | Soprano; alto; tenor; bass; relevant combined parts; full ensemble |
| General | Whole piece; user-defined parts and combinations |

Templates are optional. Users choose which parts/combinations matter for a particular score. Do not generate every possible combination automatically.

Example organ practice plan:
- Pages 3–4, pedals only: acquisition, slow tempo.
- Page 6, left hand + pedals: consolidation.
- Pages 8–10, manuals together: refinement at 80% of target tempo.
- Entire piece, all parts: performance-readiness assessment.

Each target has independent proficiency, difficulty, phase, tempo and review schedule. A combined target is not automatically promoted when constituent targets improve. Whole-score readiness should be informed by critical passages and integration practice, not by an unweighted average. Avoid double-counting time when a single session exercises overlapping targets.

Use a stable per-score mapping of atomic parts to identifiers/bit positions if adopting a bitmask. A mask expresses combinations compactly; changing templates must not reinterpret historical masks. Alternatively use a normalized target-to-part join table if easier to migrate or extend. Prefer a canonical uniqueness rule for score + passage + part set, including the whole-score case. Establish how custom parts are renamed or retired before implementation.

## 7. Adaptive scheduling

Spaced repetition for music is not identical to flashcard recall. It involves procedural memory, coordination, endurance, accuracy and interpretation. Start with a transparent heuristic and refine using actual practice outcomes.

Inputs:
- Target phase and perceived difficulty.
- Current proficiency and recent session quality.
- Previous review interval, time since practice and consistency of success.
- Upcoming performance date and user priority (urgency rather than intrinsic difficulty).
- Available practice time and user overrides.

Initial illustrative heuristic (not validated; days):

```text
baseDays = [1, 2, 4, 7, 14, 30][phase]
difficultyFactor = 1.25 - 0.12 * difficulty
proficiencyFactor = 0.5 + 0.2 * proficiency
qualityFactor = [0.35, 0.65, 1.0, 1.3, 1.7][quality - 1]
interval = max(1, round(baseDays * difficultyFactor
                        * proficiencyFactor * qualityFactor))
```

This example is a discussion baseline, not the production algorithm. Unknown ratings need neutral handling. Later revisions should consider previous intervals, repeated outcomes and elapsed time; otherwise a fixed phase-based formula cannot meaningfully adapt. Avoid overreacting to one session, cap interval growth, shorten after weak reviews, and allow earlier deadline-driven practice. Treat overdue work as due now rather than penalising the player merely for missing a day.

Separate **retention interval** from **planning urgency**: a deadline may schedule an extra review without implying a change in memory stability. Prioritize weak or overdue critical targets, distribute time within the available budget, and avoid starvation of maintenance repertoire. Support manually selected targets and explain why each recommendation was made. Do not claim scientifically validated predictions until tested.

Possible future concepts: estimated stability, confidence in proficiency, target dependencies, adaptive time budgets and session-quality trends. Keep algorithm version and scheduling inputs available for reproducibility. Test deterministically with injected dates and timezone/local-day handling.

## 8. Proposed SQLite model

Align with existing `music`, `music_metadata`, `reader_settings` and database conventions after inspecting the actual migration and backup implementation. Table/column names below are provisional.

| Table | Responsibility |
| --- | --- |
| `music_practice_metadata` | Score-level active status, default difficulty/priority, optional deadline and overall goals; one row per score for initial single-player use |
| `practice_segments` | Named page ranges and optional measure references; many per score |
| `practice_parts` | Stable atomic parts for a score, if using configurable part tracking |
| `practice_targets` | Score + optional segment + part combination; independent mutable learning/scheduling state |
| `practice_sessions` | Start/end, active duration, notes and session status |
| `practice_session_items` | Target-specific activity and assessment within a session; optional tempo and recording reference |
| `practice_target_parts` | Optional join table if normalized part sets are preferred over bitmasks |
| `practice_plans` | Proposed reusable named routines, distinct from executed sessions |
| `practice_plan_items` | Proposed ordered score-target or freeform activities with planned duration |

Suggested target fields: id, music_id, segment_id (nullable), part_mask or canonical part-set reference, difficulty, proficiency, phase, priority override, current_tempo, target_tempo, last_practised_at, next_review_at, review_interval, optional stability, algorithm_version, archived_at.

Suggested session item fields: session_id, target_id, start/end or duration, outcome/quality, tempo achieved, notes, and snapshots of relevant ratings/phase before and after review. Allow session items without a target for freeform exercises; snapshot activity label, planned duration, and order as well as actual duration and completion status. Retain enough score/target identity to preserve meaningful history if archived. Determine deletion behavior explicitly rather than accidentally losing history through cascades.

```mermaid
erDiagram
    MUSIC ||--o| MUSIC_PRACTICE_METADATA : has
    MUSIC ||--o{ PRACTICE_SEGMENTS : defines
    MUSIC ||--o{ PRACTICE_PARTS : defines
    MUSIC ||--o{ PRACTICE_TARGETS : owns
    PRACTICE_SEGMENTS o|--o{ PRACTICE_TARGETS : scopes
    PRACTICE_TARGETS ||--o{ PRACTICE_SESSION_ITEMS : reviewed_in
    PRACTICE_SESSIONS ||--o{ PRACTICE_SESSION_ITEMS : contains
```

Use foreign keys, constraints for scales and valid page ranges, indexes on due date/active status and score identifiers, and migrations compatible with existing libraries. Prefer a single source of truth for target state: score-level summaries may be derived rather than duplicate scheduling fields. Consider multiple player profiles only if justified later; do not require accounts for initial local practice.

## 9. Reader integration and lifecycle

- Reuse current score rendering, annotations, page navigation and music utility controls.
- Open the target's range without modifying the underlying score or saved setlist entry.
- Carry practice session identity across intentional reader navigation; persist active timing outside score-specific component state.
- Preserve keyboard utility state where appropriate, while releasing sounding notes on score changes or exit.
- Allow metronome tempo and tuner use without coupling them to the scheduler. A user-confirmed achieved tempo is not inferred simply from the metronome setting.
- Audio recording/playback is optional; respect permission, storage, ownership and backup behavior. Do not automatically record.
- Keep practice-specific controls unobtrusive during normal reader use. Practice should not accidentally start during a service or performance.
- Follow the selected reader mockup: contextual header subtitle such as Practice · Fugue exposition and a compact bottom panel with elapsed timer, current target, target tempo, page range, pause/resume and complete actions. No permanent additional top-bar button. Coordinate panel placement with reader navigation, annotation chrome, keyboard dock and safe-area insets; keep the score as large as practical. Completion opens the review flow; ordinary reader exit must preserve or explicitly resolve an incomplete session.
- Handle app backgrounding, screen focus, interruptions, duplicate taps, navigation replacement and manual completion consistently.

## 10. Backup, privacy and testing

Practice data is personal, local-first and should be covered by a versioned backup format. Inspect existing backup integrity and restore staging before changing format; older backups should restore safely with no practice data. Preserve referential integrity and avoid duplicate imports. Define recording links and file cleanup separately.

Tests should cover migrations, target uniqueness and part mappings, range validation, score/target deletion and archive behavior, scheduling bounds and deterministic date cases, phase regression, unrated targets, deadline urgency, partial sessions, overlapping target accounting, timer pause/resume, crash recovery, reader navigation, and backup/restore compatibility. Validate Android and iOS layouts and accessibility. Test with actual organ, piano and choral workflows.

## 11. Delivery roadmap

### P0 — Foundation
- Audit existing navigation, database migrations, reader session state and backup format.
- Define practice domain types, default whole-score target and migrations.
- Implement CRUD, active repertoire and rating/phase editing.
- Establish the visual page skeleton (Today, Repertoire, score profile and Complete Practice) using the selected references; no fabricated metrics in production.
- Add focused unit and migration tests.

### P1 — Usable Practice MVP
- Practice tab/dashboard with due targets and repertoire.
- Manual session start/pause/end, per-target outcomes, notes and history.
- Reader integration and initial deterministic scheduling heuristic.
- User overrides and safe recovery of incomplete sessions.
- Backup/restore and device validation.

### P2 — Granular practice
- Named passage targets and piano/organ/choral/custom part templates.
- Independently tracked part combinations and per-target progress.
- Better daily planning, deadlines, tempo goals and readiness summaries.
- Named session planner and reusable routines with freeform exercises, per-activity completion and immutable session snapshots.
- Refine scheduling based on practical usage.

### P3 — Refinement
- Calendar, trends, configurable practice goals, general practice reminders and richer recommendations.
- More sophisticated retention modeling, only where supported by evidence.
- Optional recording review integration and deeper analytics.
- Consider MIDI/structured-score assessment later; not a prerequisite for 2.x feature completeness.

Milestones may be reordered after implementation discovery. Avoid requiring native dependencies for the core practice system where existing infrastructure suffices. OTA eligibility must be checked against the actual installed runtime and migration compatibility; do not assume every future change is OTA-safe.

## 12. Open decisions

- Final rating scale/labels, mapping of Again/Hard/Good/Easy to scheduling inputs, and whether personal star ratings belong to bibliographic or personal metadata.
- Phase transition criteria, default schedules and interval limits.
- Part-mask versus normalized join table, stable part identities and UI for combinations.
- Whole-score summary and critical target readiness rules.
- Definition of active practice time, session recovery and date boundaries.
- Range restriction behavior, especially when the user intentionally navigates outside a target.
- Daily goal and suggested duration policy; balancing urgent preparation with long-term maintenance.
- Whether practice audio references can reuse existing per-score recording infrastructure.
- Backup format version, deletion/archive policy and eventual support for multiple players.

## 13. Decision log

| Date | Decision / direction | Status |
| --- | --- | --- |
| 2026-12-15 | Practice is the next major functional pillar after musical utilities. | Agreed direction |
| 2026-12-15 | Separate player-specific practice metadata from bibliographic metadata. | Agreed direction |
| 2026-12-15 | Use difficulty as one factor in adaptive repetition and learning phases; keep proficiency distinct. | Agreed direction |
| 2026-12-15 | Support separate hands, pedals and musical parts/combinations for selected repertoire. | Agreed direction |
| 2026-12-15 | Generalize the scheduling unit to a target defined by score, optional passage and part set. | Proposed architecture |
| 2026-12-15 | Start with a lean workflow; defer automated performance assessment. | Proposed scope |

| 2026-12-17 | Use the user-selected dashboard, score profile, routine planner, review and reader mockups as the Practice visual direction; adapt to existing theme and accessibility. | Agreed direction |
| 2026-12-17 | Establish Today, Repertoire and History with associated profile, target, planner, active session and review pages. | Agreed direction |
| 2026-12-17 | Distinguish reusable practice plans from executed sessions and support non-score activities. | Agreed direction |
| 2026-12-17 | Prefer contextual reader controls and the four-choice review presentation; scheduling mapping remains open. | Agreed design direction |
| 2026-12-17 | Build the page skeleton and local data foundation first; defer reader performance optimization and advanced analytics. | Agreed direction |

Update this log when decisions are accepted, rejected or superseded. Keep implementation status explicit; this document does not indicate that Practice has been implemented.


## 14. Research increment 01 — target identity and scheduling (2026-12-21)

The branch prototype is based on the cloud-sync feature line, which contains the
December 17 design and current cloud deletion handling. It has no production
navigation, persistence, native dependency, OTA or release configuration changes.

### Model decisions for evaluation

- Use stable atomic part IDs and a sorted canonical set; do not identify parts by
  display label or implicitly transfer proficiency to a combination. An explicit
  all-parts selection is represented as null, distinct from named part sets.
  Persist normalized part membership plus a canonical unique identity in the
  eventual schema. Validate that segment and part IDs actually belong to a score
  at repository boundaries; the pure prototype only validates their shape.
- Use one-based inclusive page ranges; no PDF or setlist modifications.
- Keep difficulty and proficiency nullable, phase manually controlled, and
  four-choice outcome separate from all three. Only an explicitly completed
  target review is eligible to change its retention schedule.
- Keep civil-calendar dates (YYYY-MM-DD) separate from timestamped session logs.
  The app must supply the musician's local date; date arithmetic is DST-independent.
- A deadline advances planned practice but does not rewrite retention state.
  A manually selected review date overrides the recommendation.

### Heuristic v1

The initial intervals use the phase base (1, 2, 4, 7, 14, 30 days), multipliers
for the four outcomes and neutral unknown ratings. Subsequent successful
due-day reviews extend the previous interval by a rating-adjusted growth
increment; weak reviews shorten it. Intervals are integer days, bounded by
phase (3, 7, 14, 28, 60, 90). Strong due-day reviews can advance a one-day
interval by one day; otherwise growth is bounded to approximately 1.8x.
An Again outcome caps recovery at three days even for long-maintained work.
Early successful rehearsals do not postpone the retention review, and repeated
same-day successful reviews cannot inflate intervals. There is no penalty purely
for lateness. Phase promotion is never automatic.

Planning presently returns a reason, due date, lateness and explicit user
priority; it does not yet rank a daily queue or propose a duration. The
deadline rule is intentionally provisional: recommend at least two days before
the performance, or today within that window. A completed same-day deadline
rehearsal can still show as due until a planning/session completion policy is
added. No automatic assessment, notification or phase transition is implied.

### Simulation

Synthetic reviews conducted on due days; fixed phase and ratings for each row.

| Target | Reviews | Resulting intervals (days) |
| --- | --- | --- |
| Fugue pages 3–4, pedals only (hard, acquisition) | Again, Hard, Good, Good, Easy, Good | 1, 1, 2, 3, 4, 5 |
| Same passage, manuals together (consolidation) | Good, Good, Easy, Good | 4, 5, 8, 10 |
| Familiar hymn, all parts (maintenance) | Good, Easy, Again, Good | 41, 73, 3, 4 |

The simulation exposed two problems with the initial implementation: rounded
multiplicative intervals could trap difficult targets at one day, and a failed
maintenance review could leave a recovery date weeks away. Both were corrected
and regression-tested. These are synthetic results, not evidence of efficacy.

### Integration audit and next increment

- `App.tsx` registers the native navigation stack; the Dashboard quick actions
  already expose an optional Practice callback. Wire those to an actual screen
  only as a subsequent P0 change.
- `utils/database.ts` initializes SQLite with foreign keys, explicit
  table creation and column migrations. Practice should have its own repository
  and migration transaction; no practice tables are installed by this prototype.
- `src/services/backup/backup.repository.ts` explicitly snapshots/replaces
  known tables rather than cloning SQLite. Extending a schema alone would lose
  practice data on backup/restore. Test reset and deletion paths, preserve
  immutable session snapshots, and define backward-compatible backup semantics
  before activating writes.
- Cloud sync uses score/setlist payloads, local identity mappings, revisions and
  deletion handling. Practice will need stable cross-device target/session IDs,
  tombstones and conflict rules, not raw local numeric music IDs in cloud data.
  Initial R&D remains local-only; don't partially sync practice.

Next: P0 screen skeleton with real empty states and local repository/schema
tests (target uniqueness, archival, deletion, backup round trips); then
session/timer persistence, explicit completion review, due queue, and Reader
integration. Keep preview and production branches unchanged.

Run the research checks with Node 24 from the repository root:
```sh
node --test ariascore/scripts/practice/research.checks.mjs
node ariascore/scripts/practice/simulate.mjs
```

22 focused pure-domain checks passed; no native build, complete app typecheck,
SQLite migration, device validation or scientific validation was performed.

## 15. Increment 02 — local Practice MVP (2026-12-21)

Implemented on the isolated Practice branch:

- Dashboard quick action, Today / Repertoire / History, local library picker,
  due counts, today's recorded minutes, active/archived target profiles.
- Whole-score default, optional page range and stable part presets (piano, organ,
  individual SATB); duplicate identities reopen the existing target rather than
  resetting progression. The PDF renderer checks page count for new passages.
- Independent difficulty, proficiency, learning phase, priority, target tempo,
  performance deadline, review-date override. Sessions use the same Reader and
  musical utilities, opening at the passage's first page; the range is a
  descriptive scope, not a hard navigation limit.
- One pending session at a time; explicit start/resume, pause and complete in the
  contextual Reader panel. Active time is checkpointed approximately every five
  seconds and on explicit pause, backgrounding or leaving the Reader. Startup
  recovers a running session as paused from its last checkpoint. An abrupt
  process termination may lose the uncheckpointed seconds.
- Completion requires positive active time and an explicit four-choice
  assessment. Schedule update and immutable before/after review snapshots are
  committed in one SQLite transaction. Cancelled sessions do not alter the
  schedule. Target deletion detaches history and cancels pending sessions.
- Additive SQLite schema, reset handling, and an optional versioned practice
  extension within local v5 library backups. Restore validates the extension
  and replaces it in the same database transaction; old archives without it
  restore no practice data, as warned by the replacement confirmation. Pending
  running sessions are exported paused. Older app builds do not understand the
  extension; do not use them to re-export Practice backups.
- No new native dependencies or runtime/build configuration changes. Cloud
  practice synchronization is intentionally deferred. Planned routines,
  configurable reminders/goals, advanced analytics and custom part templates
  remain future increments.

### Development validation

Run from the repository root:

```sh
node --test ariascore/scripts/practice/research.checks.mjs
cd ariascore
npm ci
npx tsc --noEmit --ignoreDeprecations 6.0
npm test -- --runInBand
APP_VARIANT=development npx expo export --platform android --output-dir /tmp/ariascore-practice-export
```

203 Jest tests across 28 suites and 22 pure scheduling checks passed.
TypeScript and Android JS bundle export passed. The SQLite-backed backup
integrity suite exercises duplicate targets, independent progress, timer
status, backup restore, deletion and archival. Physical phone/tablet testing
is still required (layout, navigation, interruptions and real music practice).
No native APK was generated and no OTA update was published.

Use the existing SDK-compatible AriaScore development client with Metro on
`feature/practice`; do not install an application binary over the beta.

### Keyboard visibility refinement (device feedback, 2026-12-21)

Practice forms now measure the visible viewport against the keyboard and
scroll the focused text field into view. Modal sheets reduce their available
height when the keyboard overlaps them, while native Android adjustResize is
respected to avoid applying duplicate keyboard insets. Nested forms have
independent scrolling/focus contexts; multiline notes are rechecked as they grow.
No native dependencies or manifest changes were introduced.

Device acceptance checks: edit the target tempo at the bottom of a profile,
enter several lines of review notes, edit planned minutes in a lengthy session
plan, search the library picker, and edit the daily goal; verify the focused
field and its text remain visible, the form can still scroll, and the sheet
returns to its ordinary height when the keyboard closes. Repeat in portrait and
landscape. Geometry tests cover already-resized windows, overlapping keyboards,
visible/hidden fields, and small viewports; actual IME behavior requires device
testing.
