# AriaScore Practice System — Living Design Document

**Status:** Practice MVP and mockup-led UI refinement implemented; device validation pending
**Last reviewed:** 2026-12-24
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
- More sophisticated retention modeling, only where supported by evidence; see section 16 for observation design, candidate models and validation gates.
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

| 2026-12-22 | Retain heuristic v1 as the baseline; investigate personalised retention modelling, entry-versus-exit assessments and on-device adaptive planning under section 16. | Proposed R&D documented; implementation not authorised by this design update |

Update this log when decisions are accepted, rejected or superseded. Keep implementation status explicit; later increments record prototype/MVP implementation and outstanding validation.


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

## 16. Research increment 03 — scientific foundations and personalised scheduling (2026-12-22)

**Status:** Research direction; not implemented or scientifically validated. The existing heuristic v1 (section 14) remains the scheduling baseline. This increment proposes investigation and data instrumentation before replacing it. No dependency, schema migration, UI, model training, or deployment is implied by this document update.

### 16.1 Scientific rationale and limits

- **Distributed practice / spacing effect:** Learning episodes separated in time can yield better delayed retention than massed practice. A meta-analysis of verbal learning (Cepeda et al., 2006; 317 experiments) found that effective spacing depends on the desired retention horizon. This supports revisiting established targets at increasingly separated intervals, but does not establish the prototype's particular 1/2/4/7/14/30-day defaults for music.
- **Procedural memory consolidation:** Simmons (2012) studied 29 non-pianist musicians learning a nine-note keyboard sequence with 5-minute, 6-hour or 24-hour spacing. Only the 24-hour group significantly improved accuracy at the second session; speed results also suggested possible wake- and sleep-related consolidation. This is relevant evidence for spacing motor practice, not proof that every musician or complex repertoire target needs a 24-hour gap.
- **Retrieval and reconstruction:** A delayed attempt reveals retained fluency better than a repetition immediately following practice. For music, the relevant outcome may be accurate, continuous execution at a specified tempo with the score available, not necessarily unaided memorisation.
- **Musical learning is multidimensional:** Note/rhythm accuracy, motor coordination, continuity, tempo, interpretation, endurance and confidence need not progress or decay at identical rates. A well-learned pedal part does not establish reliable hands-and-pedals execution. Avoid importing verbal-recall models or treating subjective ratings as objective performance accuracy without testing.
- **Within-session and between-session practice serve different purposes:** Immediate repetition can be valuable for acquisition and correction; it should not automatically imply better delayed retention. Preserve the current same-day and early-success scheduling safeguards. Distinguish initial learning from established repertoire maintenance.

### 16.2 Current baseline versus proposed intelligence

| Level | Behaviour | Status |
| --- | --- | --- |
| Rule-based adaptation | Phase-based starting intervals, bounded changes after completed reviews, optional difficulty/proficiency, and independent target schedules; deadline and manual overrides influence planning separately. | Heuristic v1 implemented; parameters experimental |
| Personalised retention | Estimate how durable a specific skill is for this player; adapt model parameters using their observed delayed practice outcomes. | Proposed R&D |
| Contextual practice planning | Combine retention estimates, time availability, performance dates, user priorities, target dependencies and practice preferences to recommend a feasible session. | Proposed later R&D |

The existing schedule is responsive to practice outcomes; it does not yet establish a statistically fitted individual model. Preserve the transparent baseline as a fallback and comparator. Do not conflate a learning stage, current proficiency, rating, priority, or deadline with predicted retention.

### 16.3 Candidate models

**FSRS-inspired difficulty, stability and retrievability.** Anki's Free Spaced Repetition Scheduler models difficulty (how challenging it is to strengthen a memory), stability (time for recall probability to decline to a reference level), and retrievability (estimated recall probability at the elapsed interval). It can fit parameters against review histories. Investigate analogous target-specific quantities for musical execution. Do not assume FSRS's flashcard parameters, outcomes, or target retention settings are valid for motor learning.

**Half-life regression (HLR).** Settles and Meeder (2016) describe a trainable language-learning model in which estimated memory strength depends on learner/item features and previous observations. A lightweight musical adaptation could test an exponential decay baseline:

```text
p(t) = 2 ^ (-t / h)
h = 2 ^ (w · x)
t_next = -h * log2(p_target)
```

Here t is elapsed time, h is an estimated half-life, x is an eligible feature vector and w contains fitted coefficients. Alternatively define stability S as duration to a 90% predicted success level, giving the illustrative curve p(t) = 0.9 ^ (t / S). These are candidate mathematical assumptions, not measurements of musical competency or chosen production formulas. Define a meaningful observed success criterion before fitting and compare alternative decay shapes with held-out data. An estimated probability must not be displayed as percentage mastery.

**Incremental personalisation.** Start with population-independent conservative defaults and shrink individual estimates towards the baseline until sufficient evidence accumulates. Fit or update a small regularised model on-device rather than requiring a neural network, LLM, microphone, cloud service or account. Estimate uncertainty, constrain interval growth/recovery, handle sparse targets and cold starts, and allow reset/recalibration and manual overrides. Preserve algorithm version and prior estimates for reproducibility. Only enable personalised scheduling when it demonstrably improves on the heuristic; otherwise retain v1.

### 16.4 Observation design and data requirements

An essential distinction is **entry performance (retention)** versus **exit performance (progress after today's practice)**. A successful final run may reflect newly reacquired fluency rather than what remained from the previous session. A lightweight optional opening assessment before warm-up/repetition on the target can provide a delayed observation. Record the observation context and avoid penalising users who skip it.

Audit existing session history and immutable before/after snapshots before adding fields; reuse existing data rather than duplicate it. Potential additional versioned observations include:

| Observation | Purpose |
| --- | --- |
| Stable target identity, part combination, passage and target version | Compare like-for-like performances; avoid transferring mastery across unrelated targets |
| Actual elapsed time since prior eligible review, planned interval and schedule version | Fit delayed-performance curves using actual, not assumed, intervals |
| Entry assessment / first-run outcome and assessment conditions | Measure retained performance before relearning |
| Exit assessment, outcome and achieved tempo | Measure same-session improvement separately |
| Goal tempo and assessed tempo, when explicitly supplied | Distinguish reliable execution under comparable tempo conditions |
| Active practice duration, technique/method and repetitions where optionally supplied | Investigate useful session lengths and approaches; do not infer learning merely from time or metronome use |
| Scheduled, early, late, manual, deadline-driven or unscheduled review | Separate voluntary planning behaviour from retention observations |
| Difficulty, phase, proficiency, priority and deadline snapshots | Preserve context; priority and deadline are planning inputs, not labels of memory strength |
| Missing/partial/abandoned status; model prediction and uncertainty at review time | Exclude ineligible observations from successful-review updates and evaluate prospective calibration |

Avoid demanding detailed journalling from every musician. Optional quick entry and exit ratings (e.g. the established four-choice vocabulary) may be sufficient for a first experiment. Do not silently map skipped ratings to failure, interpret self-report as objective accuracy, or treat an unobserved missed review as forgetting. Keep observations immutable, mutable model state separate, and historical backups backward compatible. Add synchronisation only after stable cross-device identity, merge and deletion rules are established. Practice remains local-first; no pooled telemetry or cross-user training without a separate explicit consent/design review.

### 16.5 Musical targets and personalised planning

The existing independent-target architecture is central to this research. A score's whole-piece target and its passage/part sub-targets can have different learning rates and retention intervals. For example, an organist may retain a hymn's manuals for weeks while a demanding pedal passage needs earlier revision, or perform separate hands reliably without being ready to combine them. Parent readiness should account for critical passages and integration runs rather than average the children mechanically. Practice overlap must not double-count session time or automatically grant a successful review to all overlapping targets.

Patterns worth testing (not established user facts): recurring difficulties with particular part combinations; differing retention by learning phase or target type; improvement after shorter distributed sessions; and tempo-dependent changes in execution. Use only observed, comparable data and distinguish correlation from causation. Do not recommend an intervention with unwarranted confidence from a handful of reviews.

Keep two mechanisms separate:

- **Retention model:** estimate delayed success under specified conditions, with uncertainty and a recommended review window.
- **Planning model:** choose and order work within the user's available time, balancing weak/overdue targets, upcoming services or performances, importance, maintenance coverage, and preferences. Performance deadlines can trigger additional rehearsals without inflating or reducing the intrinsic retention estimate. A user can always practise or defer a target manually.

A hypothetical 45-minute organ session could distribute 12 minutes to a weak pedal passage, 15 to an upcoming communion voluntary, 10 to a fugue exposition due for consolidation, and 8 to established repertoire maintenance. Explain each recommendation in ordinary language (e.g. "frequently rated Hard after a week" or "performance on Sunday"), rather than exposing an opaque score. Suggestions are advisory; avoid starving maintenance targets or prioritising frequently practised material merely because it has more data.

### 16.6 R&D delivery and validation gates

1. **Instrument (next research increment):** Audit v1's actual scheduling inputs, persistence and review entry flow; design a low-friction entry/exit assessment and append-only observations. Add versioned schema/backup migration and deterministic tests if implemented. Preserve current scheduling.
2. **Model offline:** Build a deterministic simulation and candidate prediction module; compare v1 with simple fixed-interval and personalised baselines. Synthetic data can test bounds and recovery, not efficacy. Collect voluntary real practice logs with actual elapsed intervals and assessment context.
3. **Fit and shadow-evaluate:** Estimate target/player parameters with regularisation and minimum evidence requirements; compute predictions beside v1 without changing due dates. Use chronological held-out observations to avoid leakage, including early/late reviews, sparse targets and phase changes. Check probability calibration (Brier score/log loss for a defined binary outcome, or suitable ordinal metrics for ratings), prediction error/uncertainty, and per-target/per-player results.
4. **Trial planning:** If prediction performance and calibration justify the change, opt in to bounded personalised recommendations; measure delayed proficiency at comparable tempo/setup, practice minutes needed to maintain repertoire, deadline readiness, user burden and override frequency. Compare against v1 prospectively; verify that improvements are not just more frequent practice or selection bias.
5. **Release decision:** Document real validation, fallback, privacy, backup and device acceptance results. Keep the baseline available; no automated performance assessment, beta integration, OTA or native release is authorised merely by proposing this R&D.

### 16.7 References

- Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T., & Rohrer, D. (2006). Distributed practice in verbal recall tasks: A review and quantitative synthesis. *Psychological Bulletin*, 132(3), 354–380. [DOI: 10.1037/0033-2909.132.3.354](https://doi.org/10.1037/0033-2909.132.3.354).
- Simmons, A. L. (2012). Distributed practice and procedural memory consolidation in musicians' skill learning. *Journal of Research in Music Education*, 59(4), 357–368. [DOI: 10.1177/0022429411424798](https://doi.org/10.1177/0022429411424798).
- Settles, B., & Meeder, B. (2016). A trainable spaced repetition model for language learning. *Proceedings of ACL 2016*, 1848–1858. [Paper](https://research.duolingo.com/papers/settles.acl16.pdf).
- Anki FAQs. [What spaced repetition algorithm does Anki use?](https://faqs.ankiweb.net/what-spaced-repetition-algorithm). Technical reference for FSRS's difficulty/stability/retrievability framework, not evidence of efficacy for music.

## 17. Practice settings and scheduling presets (2026-12-22)

**Status:** Dedicated Practice settings implemented: daily goal, optional default session duration, Recommended or Custom review scheme, editable initial/maximum phase intervals, restore defaults and example preview. Preferences are device-local; changes affect subsequent reviews only. Interval choices are captured in custom review history; the backup validator accepts both algorithm versions. Notification delivery and the FSRS-inspired mode remain future work. Device validation pending.

### Settings structure

Use the app's existing grouped settings components and theme; prefer an accessible dedicated Practice settings screen when the single-sheet settings become too extensive. Retain the header gear as the entry point.

| Group | Proposed options |
| --- | --- |
| General | Daily practice goal (existing), optional preferred practice days, default session duration, first day of the practice calendar if needed |
| Scheduling | Recommended (current heuristic), Custom scheme, and an experimental FSRS-inspired adaptive mode only when available; reset defaults; explain review interval versus priority and deadline |
| Reminders | Optional daily practice reminders at the chosen local time and days; optional approaching-performance reminders; avoid notifications for every due target by default |
| Practice session | Default review prompt behaviour, optional entry assessment, timer/metronome defaults appropriate to practice without changing ordinary Reader settings |
| History and data | Practice data export/backup, reset learned scheduling parameters without deleting history, privacy and model/version information |

Do not display non-functional toggles. Existing preferences should remain valid during migration; new options must be wired to actual behaviour and covered by tests before being exposed.

### Custom review schemes

Allow advanced users to create their own phase-based scheme while retaining a sensible recommended preset. Expose initial intervals and maximum intervals in days for each learning phase (defaults: initial 1/2/4/7/14/30, maximum 3/7/14/28/60/90). Optionally expose review outcome adjustment factors under advanced settings after validating bounds. Show a small example of a resulting schedule before saving; validate positive integer intervals, maximum >= initial, and conservative recovery/growth constraints. Restore recommended defaults without deleting any practice history. Retain per-target date overrides.

A custom heuristic scheme is distinct from an experimentally fitted FSRS-inspired model. For the latter, expose a desired readiness/retention target or workload preference rather than asking musicians to edit internal trained weights. Keep manually assigned priority and performance deadlines separate from retention. Version/snapshot the selected scheme and model inputs at review time; apply changed schemes to subsequent reviews by default rather than silently rewriting every existing due date. Offer explicit, explained rescheduling later if useful. Keep preview and committed scheduling calculations consistent.

### Notifications

The current app manifest/dependencies do not expose a notification module. Evaluate an appropriate local-notification integration and SDK compatibility, permissions, platform-specific scheduling, calendar/timezone changes, notification cancellation/replacement, and restore behaviour. Start with user-enabled general practice reminders; avoid requesting permission automatically. No push service or server is necessary for basic local reminders if the selected platform integration supports them. Actual device delivery must be tested on Android and iOS. A native dependency/configuration change generally requires a new compatible binary; do not assume that notifications can be shipped through an OTA alone. Do not offer an enabled reminder switch until the corresponding scheduling functionality is implemented.

### Incremental delivery

Navigation, grouped settings and initial persisted custom schemes are implemented with scheduler tests and preview/commit parity; next implement actual opt-in local notifications when a compatible native build is planned. Keep the FSRS-inspired engine in the research track from section 16 until shadow validation justifies enabling it as a scheduling mode.

## 18. Direct excerpt targets (2026-12-23)

The Practice Library picker supports Whole score and Excerpt modes. A musician can select a local score, enter inclusive PDF page numbers (blank end means a single page), optionally name the excerpt and choose parts. The actual PDF page count is verified before saving. The excerpt is created directly as a scheduled target without creating a whole-score target or copying the PDF. Identical score/range/part identities reuse or restore their existing target rather than duplicating its history. Custom or imported repertoires can include individual excerpts; linked setlists retain their source-based membership. The existing profile-based Add sub-target workflow remains available.

Device validation is pending.

## 19. Future maturation — musician's practice logbook (2026-12-24)

**Status:** Accepted as future product direction / backlog, not an instruction to implement or release immediately. Baseline audited against `feature/practice` commit `f5716b1580185ddb5570f9faf0583a58f75bdc8b` (23 December); device and release validation remain separate.

**Reference:** The three user-supplied practice-logbook images (24 December 2026) depict sixteen worksheets spanning repertoire, skills, tempo, time, consistency and reflection. Use their functional categories as inspiration; do not duplicate their artwork, layouts or sixteen separate paper forms. Reuse the existing AriaScore visual language and capture common information once.

### 19.1 Product direction and boundaries

AriaScore is designed by a practising musician primarily for his own musical workflow and shared with other musicians. Practice remains optional: users who simply read scores, annotate and organise setlists should encounter no additional friction. The long-term opportunity is an integrated, local-first practice journal that connects scores, excerpts, musical utilities, self-assessment, planning and retention scheduling. Track both repertoire and general musicianship, but do not turn this into a full music tuition, ear-training exercise-generation, notation-editing or automated performance-grading platform. Standalone logs need no sheet music or sound generation.

### 19.2 Coverage and opportunity matrix

**Existing** means a working foundation visible in the branch code or documented implemented increment, not a claim of public release. **Extend** means reuse an existing entity or workflow. **New** means a capability not currently implemented in the audited baseline. The distinction matters: a calendar does not itself constitute a streak tracker, and an outcome rating is not objective proficiency.

| Logbook worksheet | What has already been done | What can be built upon / future maturation |
| --- | --- | --- |
| Rhythm practice | Score/part targets, metronome utility, timer, review outcome and notes. | **New + extend:** standalone rhythm activities and reusable exercises; goals, optional subdivisions/time signature, attempts and focus tags; time and reflections. Reuse the existing metronome when requested. |
| Sight-reading practice | Reader, whole-score/excerpt practice and session history. | **New + extend:** unscored sight-reading activities or linked scores; checklist of passages, focus (notes, rhythm, key signatures, phrasing, continuity), optional first-pass assessment and reflection. Do not require repeatedly reviewing the same sight-reading material. |
| Ear-training practice | Pitch reference, keyboard and general review/notes infrastructure. | **New:** standalone logged activities for interval, chord, melodic or rhythmic listening, dictation and similar externally supplied exercises. Optional checklist, duration, self-assessed outcome and notes. No requirement for generating exercises or audio. |
| Music-theory practice | Repertoire planning, session timing and review patterns. | **New:** non-score study activities, configurable topics/goals (harmony, analysis, counterpoint, etc.), tasks, time, progress and notes. Not a theory teaching engine. |
| Song/piece practice tracker | Target identity, review date, phase, difficulty, proficiency, priority, timed sessions, outcomes and notes. | **Extend:** explicit goal checklist, structured focus tags (technique, rhythm, accuracy, expression, etc.), session-specific goals and qualitative progress. Keep goal achievement distinct from review quality. |
| Song/piece progress tracker | Score profiles, independent whole-score/excerpt/part targets, difficulty, target tempo, deadline, ratings, review history and repertoire collections. | **Extend:** aggregate piece timeline, goals/milestones, section-by-section progress and fulfilment, total active time and longitudinal assessments. Show separate evidence for full runs; do not average section ratings into an invented mastery percentage. |
| New song/piece to learn | Library picker, score identity/composer metadata, exploration phase, difficulty, priority, deadline and manual start. | **Extend:** optional new-piece onboarding: intended outcome, initial objectives, target performance date and practice budget; quick start with no mandatory form. Later review the goals and adjust. |
| Difficult parts to practice | Named page ranges, direct excerpt targets, part combinations and profile sub-targets with independent review scheduling. | **Extend:** connect to named score sections and nesting where available, label trouble spots/measure references, flag critical passages and capture next steps; surface weak or due passages without duplicating target history. Verify any newer section work on its actual branch before merging. |
| Technique improvement tracker | Target parts, phase/proficiency, outcomes and notes. | **New + extend:** optional reusable technique tags and standalone drills (rhythm, speed, accuracy, tone, dynamics, articulation, phrasing, expression; organ-specific pedal technique, coordination and registration where appropriate). Track practice frequency and comparable user assessments separately. |
| Speed and tempo tracker | Target BPM, user-entered achieved BPM per completed session, and conservative recommended starting tempo in the practice dock. | **Extend:** current comfortable tempo, best confirmed reliable tempo, goal and dated trend; distinguish tempo attempted from achieved cleanly; optionally save beat unit and setup/context. Permit lower-tempo refinement and changing goals. |
| Metronome practice | Existing metronome; user-invoked suggested starting tempo (75% of goal initially, or last achieved +5 after Good/Easy, capped at goal). | **Extend:** optional tempo ladder, editable steps with completion/quality and notes, quick handoff to metronome, explicit confirmation of achievement. Track timing, consistency, accuracy and transitions; never infer success from running a metronome. |
| Practice time log | Persisted active seconds, completed timestamp, target, outcome and notes; History, calendar and daily/weekly summaries. | **Extend:** journal by date, duration, activity, focus and optional productivity reflection; manual/backdated non-score entry and corrections with audit history; filters by repertoires/skills. Preserve actual time, planned time and incomplete activity separately. |
| Practice streak tracker | Calendar with scheduled targets and completed sessions, daily practice goal and activity data. | **New derived view:** current/longest streak, practice days and month heatmap; optional preferred practice days and non-punitive consistency goals. Distinguish days with logged practice from days meeting a time goal. |
| Weekly progress review | Completed session history, weekly duration/activity chart, target states and due schedule. | **New derived view:** time, days, goals completed, progress per piece/activity, notable improvements, challenges, next week's focus and editable reflection. Compute from existing records rather than re-entering them. |
| Monthly progress review | History, calendar, goals/preferences and review snapshots provide the raw data. | **New derived view:** monthly time, days, goal completion, tempo/proficiency changes where comparable, repertoire maintenance and skill distribution, what went well, areas to improve and next month's goals. Include manual reflection and optional export later. |
| What I improved | Review outcomes, practice notes and self-assessed proficiency; before/after review snapshots. | **Extend:** reflection journal across technique, speed/accuracy, consistency, musicality and practice habits; concrete achievements and next actions. Support an editable period review; only surface claims supported by the logged data. |

### 19.3 Unified capture and interaction model

- Retain **Overview / Calendar / Repertoire / History**. History can evolve into a Journal with chronological logs, filters and weekly/monthly review views; avoid creating a permanent tab for every worksheet. Existing reader-based practice stays unchanged for musicians who decline extra fields.
- Introduce optional **Activities** (rhythm, sight-reading, ear training, theory, technique, warm-up, scales, improvisation and custom categories). Activities can be score-independent or optionally reference a score/target. A short ad hoc activity can be timed/logged without creating PDF files, a dummy library entry, a repertoire profile or a scheduling obligation. A reusable routine may mix score targets and activities.
- A **goal** defines a desired result; an **activity** is what is done; a **session** records what happened; a **review** records perceived performance/retention; a **reflection** interprets progress. A focus tag is optional context, not a separate mandatory rating. Goal checkboxes can be completed, deferred or reopened without modifying earlier reviews.
- Quick review remains minimal (Again / Hard / Good / Easy for scheduled targets, duration, optional notes). Extra detail can be expanded: goals met, techniques addressed, application context, achieved tempo and next steps. General activities can be marked completed with no repertoire outcome. Do not automatically convert the four scheduler outcomes into five-star productivity or mastery ratings.
- Offer quick actions from the score's Info/Reader and repertoire target, but ordinary reading, service playing and annotation must remain free of practice controls unless explicitly invoked.
- Reusable plans remain distinct from setlists. Snapshot plan activities, goal labels and context at execution; the same target across multiple repertoires shares history rather than multiplying recorded minutes.
- Tempo details: keep target BPM, last comparable successful BPM, and highest confirmed comparable BPM separate; preserve beat unit (e.g. crotchet versus dotted crotchet), target/part combination and historical goal changes if available. Avoid ranking raw BPM across incompatible beat units or pieces. Let a player deliberately reduce tempo without suggesting regression by default.
- Weekly/monthly reports auto-fill from records, with optional reflections and next-period goals saved separately. Historical reports should distinguish actual recorded facts from estimates and user-written interpretations; incomplete coverage should be labelled rather than filled with fictional progress.

### 19.4 Data, analytics and recommendations

Use the current `practice_targets` and `practice_sessions` as the starting point, not as a reason to rebuild existing scheduling. The current schema requires a music reference for targets and a rating for completed sessions; general activities therefore need an explicit additive domain/schema design, not fake score IDs or fake review outcomes. Examine backfill and compatibility before choosing a session-item abstraction or separate activity log. Prefer one unified timeline/query layer, stable identities, transactional writes and versioned backups. Preserve current review snapshots, target identities and schedules. Proposed entities (names provisional): activity definitions, goal records and goal events, session activity/item records, focus tags, optional tempo attempts/observations, period reflections and reusable plan definitions. Use nullable optional metadata and keep an explicit record of user edits.

Analytics should be deterministic and local-first:

- Summarise active seconds once per unique session or non-overlapping timed item. Exclude paused time; define completed, partial, cancelled and manually entered time distinctly. Do not count an abandoned session as a successful review. Current history query is completed-only; if tracking partial work is added, expose it transparently in separate metrics and do not rewrite the meaning of prior totals.
- Define local-day boundaries (including sessions spanning midnight, timezone changes and backdated entries) before implementing streaks and reports. Choose a documented attribution or split policy for timed sessions; avoid a complete session being counted twice. Calendar dates, review dates and actual practice dates are not interchangeable.
- Current streak should tolerate today still being in progress; longest streak and total practice days derive from qualifying days, with explicit optional rest-day settings rather than pressure to practise every day. A goal streak is a separate optional view.
- Goals completed count explicit goal completion events (not simply Good/Easy reviews); use period denominators only when defined. Show no-data/unrated states honestly. Preserve history after archival/deletion according to existing retention/backup policies.
- Tempo trends and self-assessed proficiency changes can support reflections, but not objective claims about technique or readiness. Compare like with like and show missing measurements. Practice frequency, time spent and productivity/quality are separate dimensions.
- The scheduling algorithm remains an advisory retention model independently of goals, streaks, deadlines and sentiment. Use repeated observations and tag patterns to propose priorities or focus only when there is sufficient evidence. General skill practice can use optional recurring scheduling or a review scheme where meaningful; avoid automatically applying repertoire retention intervals to one-off sight-reading or theory work. FSRS-inspired research remains subject to section 16's validation gates.
- No automatic recording, automatic performance grading, cloud telemetry or cross-user model training. Treat optional practice notes as personal data. Account for backup/restore, deletion, local/portable IDs and sync conflict handling before extending Practice cloud sync.

### 19.5 Proposed implementation sequence (not release commitments)

| Increment | Build on existing work | Acceptance and dependencies |
| --- | --- | --- |
| A — Journal and tempo | Existing completed sessions, notes, calendar, target BPM and achieved BPM; improve per-target history, tempo trend and date/focus views. Add optional goal/focus fields with a compatible migration. | Existing records and restores remain valid; no forced new fields; tempo goals and outcomes are separate, no duplicate session counts. |
| B — General activities and plans | Add standalone musicianship activity definitions, timer/manual logs, optional goal checklist and mixed reusable practice routines. Reuse Reader only when linked to an actual score. | Timed and backdated activity logs work without a PDF, optional ratings and scheduling; switching/interruptions preserve timing; backup and delete semantics verified. |
| C — Technique and deliberate practice | Build configurable focus/technique taxonomies, difficult-section links, per-attempt tempo ladder and optional entry/exit assessments. | Parts/sections remain independent; completion requires user confirmation; metronome handoff is reversible; verify named-section integration against current branch. |
| D — Insights and reviews | Derive streaks, skill distribution, weekly/monthly summaries and reflections from A–C. Basic streaks or simple summaries may be implemented earlier using existing logs. | Test local calendar day boundaries, no-data weeks, duplicate repertoire memberships, archived targets, corrections, partial sessions and changed tempo goals. Reports agree with journal totals. |
| E — Longitudinal R&D | Use voluntary structured observations for personalised planning; optional export and longer-range reflection; refine custom routine/reminder behaviour. | Follow section 16; do not claim learning efficacy without prospective validation. Only enable intelligent recommendations when evidence and device tests justify them. |

Prioritise increments that improve actual musical practice and can be tested at the instrument. Keep feature branches isolated where appropriate; native/runtime, OTA, preview and store release gates remain distinct. This backlog is not contingent on facial gesture research being complete, and does not make any of these additions mandatory for the first public release.

### 19.6 Evidence and remaining verification

Baseline sources reviewed: this living document (sections 3, 6, 15–18), `ariascore/screens/PracticeScreen.tsx`, `ariascore/src/services/practice/schema.ts`, `repository.ts`, `types.ts`, `tempo.ts` and `calendar.ts` on `feature/practice` at the reference commit. The audited screen exposes Overview, Calendar, Repertoire and History, with completed session lists, goal/time summaries and pending/daily-plan controls. The repository records completed sessions with active seconds, notes, achieved tempo and review snapshots. This is a read-only source assessment, not a new test run or proof of device/release availability. General activities, structured goal/focus logging, tempo ladders, streaks and periodic reviews are proposed, unless later implementation is independently verified. Revisit this matrix as each increment ships.

## 20. Practice journal, reusable routines and Events foundation (2026-12-28)

Implemented on the isolated `feature/practice-events` branch, based on the scanner/annotation preview baseline to retain the newer hierarchical named-section picker. No release-channel change.

- History becomes a practice journal with independently logged technique, warm-up, scales, sight-reading, ear training, theory, improvisation and custom activities. Log a duration manually for today or a past day, or use the foreground activity timer and explicitly save. The timer pauses on backgrounding and is deliberately not a completed review. Activity records can be corrected/deleted. They are stored separately from score reviews (no fake library entry, target or assessment).
- Calendar, daily/weekly totals, weekly/monthly journal summaries and non-punitive practice-day streaks use the unified timeline. Counts are based on logged records; a score review is attributed to its completion day in the device's current local timezone, while a manually logged activity keeps its selected local date. This avoids duplication across repertoire memberships, but does not detect overlapping manually entered practice durations. The activity timer is in-memory until explicitly saved; an app termination can lose unsaved time. No automatic grading.
- Each target profile displays recent actual reviews and achieved tempo observations. Repertoire summaries show how many rated targets are self-assessed confident/mastered, not a percentage of objective readiness.
- Save an ordered target-only daily plan as a reusable routine. Starting a new run snapshots the targets, order, labels and durations, omits archived/deleted targets, and starts without prior session IDs. Routines are distinct from performance setlists. Mixed score/standalone-activity routines, persistent in-flight freeform timers, structured goal tracking, tempo ladders and advanced periodic reflections remain future enhancements.
- Events are local dated records (service, rehearsal, concert, recital, exam or other), with title, location, notes and planned/completed/cancelled status. Create/edit from the Practice calendar; upcoming planned events appear on Overview. Link an existing repertoire or explicitly create a linked repertoire from a setlist. Linking preserves the existing shared target identities, programme order and retention history. There is no separate event copy of a score.
- The earliest upcoming planned event linked to an active repertoire influences the planning deadline for its member targets. Completion, cancellation or removal of the event removes that context; it never changes the retention interval or historical review. Events may exist without a repertoire. An event points to one repertoire in this increment; multiple programmes, start/end times, recurrence, reminders and external calendar integration are deferred to the dedicated Events module.
- Additive SQLite tables, validated optional backup fields, foreign-key deletion handling and reset/restore coverage keep older Practice backup imports compatible. New backups preserve activities, routines and events in this version; older app versions cannot round-trip these newer fields. Cloud sync and notification delivery are not included in this increment. Device-local daily plans and preferences retain their existing storage.
- No facial gesture, scanner engine, native runtime or OTA publication changes were required. Run Android/tablet usability and interruption tests before promoting this branch.

## 21. Practice and Events development-cycle closeout (2026-12-29)

The current Practice module supports shared score/excerpt targets, adaptive or custom spaced review, practice plans and reusable routines, journal activities, calendar scheduling, goals and summaries, and local backup/restore. Events support dated and timed services, rehearsals, concerts, recitals, exams and other engagements, recurrence, individual/following occurrence editing and deletion, and direct performance access.

- An event can stand alone, link directly to a setlist (no practice targets), or link to a practice repertoire. A setlist may explicitly be linked to Practice, but is not automatically added. Removing the Practice association preserves the setlist, repertoire and learning history. Legacy linked setlist events are migrated without losing their existing association.
- Duplicate an event from its details: copy programme, times, reminder, notes and location into a new planned draft; choose its date and save. The original occurrence, completion state and series identity are not copied.
- Export an individual event, its upcoming series, or all upcoming planned events as a standard iCalendar (.ics) file. Concrete occurrences preserve rescheduled dates. Calendar times are floating local times; all-day events have an exclusive next-day end. This is an explicit export/import snapshot, not two-way calendar sync. The receiving application determines import and duplicate handling.
- Set optional event reminders (15/30 minutes, 1/2 hours, 1 day or 1 week before). Due reminders are prioritised on the dashboard and Practice Overview and marked on calendar event cards when the screen is focused. Calendar exports include display alarms for planned events; calendar notification delivery depends on the receiving application and its settings. For date-only events the reminder is relative to midnight. AriaScore itself does not deliver background notifications in the current native runtime.
- Reminder and programme links are persisted in additive SQLite migrations and local backups. Existing backups remain readable. No changes to native packages or runtime configuration are required by this increment.
- Automated regression: 504 tests in 68 suites passed; TypeScript and Git whitespace validation passed. On-device validation of the calendar import/share UI, reminder display, and actual calendar notification delivery remains outstanding.

Close the feature-development cycle here. Prioritise real-world practice and performance feedback, usability corrections, reliability and native integration. Defer native notification scheduling, bidirectional calendar sync, advanced recurrence, overnight times and research-driven scheduling changes until justified by a future build and device testing.

## 22. Native local notifications (2026-12-29)

Implemented on a separate native feature branch using the Expo SDK 58-compatible `expo-notifications` package. The existing Events/Practice OTA branch remains free of native changes. The native integration uses runtime `2.0.0-notifications.1`; it must be reconciled with any concurrent scanner/gesture native work before producing the next shared preview build. Do not publish this branch to the older `2.0.0-scanner.2` runtime.

- Both device notification categories are opt-in under Practice settings. Event alerts use each planned event's stored offset; date-only events use local midnight. The daily Practice reminder is a native repeating daily or selected-weekday alarm at a user-selected local time, independent of whether the day's goal is already met.
- Request OS permission only from saving explicitly enabled settings, never at app launch. Denied/revoked permission cancels owned pending notifications and leaves the settings available so the user can grant permission later. Separate Android channels allow system-level control. Local only: remote notifications are disabled in the Expo config plugin, and no push token is requested.
- Reconcile committed event data on startup/foreground return, event CRUD (including series), replace/restore and database reset. Stable namespaced identifiers and schedule fingerprints retain unchanged alarms, replace edited ones and remove cancelled/deleted ones without touching unrelated notifications. Notifications already displayed for invalidated events are dismissed best-effort.
- Schedule the next 56 future event reminders plus up to seven weekly practice schedules, with headroom below the iOS pending-request limit. Refill the queue when the app is opened or events change. Existing in-app and calendar-export reminders are independent. Old native binaries detect the missing module without evaluating the Expo notification entry point and leave the OS settings unavailable.
- Tapping an event notification opens its calendar entry/details; tapping a Practice notification opens Overview. Foreground banners and sounds are suppressed in the Reader to avoid interrupting score reading. Android uses best-effort local scheduling, not exact alarm permission; OS battery, Focus/DND and channel settings may defer or suppress notifications.
- Verified 514 automated tests across 71 suites, TypeScript, OTA runtime configuration, and Android/iOS Expo module autolinking. No native APK/IPA was built in this workspace; actual delivery, cold-start/foreground taps, reboot/permission changes and real-world timing require native-device validation.
