/** Metadata editor writes music_metadata.title. Legacy scores can retain an
 * older music.title; use the edited title for cloud reads and local selection.
 * Both aliases must be present in the surrounding LEFT JOIN.
 */
export const CLOUD_SCORE_TITLE_SQL = "COALESCE(NULLIF(TRIM(mm.title), ''), m.title)";
