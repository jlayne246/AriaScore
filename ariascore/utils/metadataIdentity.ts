/**
 * Preserve the original title/composer index semantics for legacy libraries,
 * while distinguishing arrangements. Normalise missing/blank arranger values
 * and ignore ASCII case in the arranger so spelling-case alone is not distinct.
 * The application-level lookup also normalises title and composer as before.
 */
export const METADATA_IDENTITY_INDEX_MIGRATION = `
  CREATE UNIQUE INDEX IF NOT EXISTS idx_music_metadata_title_composer_arranger
  ON music_metadata (title, composer, lower(trim(coalesce(arranger, ''))));
  DROP INDEX IF EXISTS idx_music_metadata_title_composer;
`;

export const METADATA_DUPLICATE_QUERY = `
  SELECT id
  FROM music_metadata
  WHERE lower(trim(title)) = lower(trim(?))
    AND lower(trim(coalesce(composer, ''))) = lower(trim(?))
    AND lower(trim(coalesce(arranger, ''))) = lower(trim(?))
    AND (? IS NULL OR id != ?)
  LIMIT 1
`;

export function metadataIdentityParams(
  title: string,
  composer?: string,
  arranger?: string,
  excludeMusicId?: number
): [string, string, string, number | null, number | null] {
  return [
    title.trim(),
    (composer ?? "").trim(),
    (arranger ?? "").trim(),
    excludeMusicId ?? null,
    excludeMusicId ?? null,
  ];
}
