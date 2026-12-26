/** @jest-environment node */
const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const {
  METADATA_IDENTITY_INDEX_MIGRATION,
  METADATA_DUPLICATE_QUERY,
  metadataIdentityParams,
} = require("../metadataIdentity.ts");

function withLibrary(run) {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`
      CREATE TABLE music_metadata (
        id INTEGER PRIMARY KEY, title TEXT NOT NULL, composer TEXT, arranger TEXT
      );
      CREATE UNIQUE INDEX idx_music_metadata_title_composer
        ON music_metadata (title, composer);
      INSERT INTO music_metadata VALUES (1, 'Example piece', 'Composer', NULL);
    `);
    db.exec(METADATA_IDENTITY_INDEX_MIGRATION);
    run(db);
  } finally {
    db.close();
  }
}

function duplicate(db, title, composer, arranger, excludeId) {
  return !!db.prepare(METADATA_DUPLICATE_QUERY)
    .get(...metadataIdentityParams(title, composer, arranger, excludeId));
}

describe("arrangement-aware score identity", () => {
  test("migrates existing libraries without deleting metadata and is repeatable", () => {
    withLibrary(db => {
      db.exec(METADATA_IDENTITY_INDEX_MIGRATION);
      assert.equal(db.prepare("SELECT COUNT(*) AS count FROM music_metadata").get().count, 1);
      assert.equal(db.prepare("SELECT arranger FROM music_metadata WHERE id = 1").get().arranger, null);
      const indexes = db.prepare("PRAGMA index_list('music_metadata')").all().map(row => row.name);
      assert.ok(indexes.includes("idx_music_metadata_title_composer_arranger"));
      assert.ok(!indexes.includes("idx_music_metadata_title_composer"));
    });
  });

  test("allows the original and different arrangements, but rejects the same arrangement", () => {
    withLibrary(db => {
      const insert = db.prepare("INSERT INTO music_metadata VALUES (?, ?, ?, ?)");
      assert.equal(duplicate(db, "Example piece", "Composer", "Arranger A"), false);
      insert.run(2, "Example piece", "Composer", "Arranger A");
      assert.equal(duplicate(db, "Example piece", "Composer", "Arranger B"), false);
      insert.run(3, "Example piece", "Composer", "Arranger B");
      assert.equal(duplicate(db, " EXAMPLE PIECE ", " composer ", " arranger a "), true);
      assert.throws(() => insert.run(4, "Example piece", "Composer", " arranger a "), /UNIQUE/);
      assert.equal(db.prepare("SELECT COUNT(*) AS count FROM music_metadata").get().count, 3);
    });
  });

  test("treats missing, empty and whitespace-only arranger as the original", () => {
    withLibrary(db => {
      assert.equal(duplicate(db, "Example piece", "Composer"), true);
      assert.equal(duplicate(db, "Example piece", "Composer", ""), true);
      assert.equal(duplicate(db, "Example piece", "Composer", "  "), true);
      assert.throws(() => db.prepare("INSERT INTO music_metadata VALUES (2, ?, ?, ?)").run("Example piece", "Composer", ""), /UNIQUE/);
    });
  });

  test("excludes the edited score itself, but not a conflicting arrangement", () => {
    withLibrary(db => {
      db.prepare("INSERT INTO music_metadata VALUES (2, ?, ?, ?)").run("Example piece", "Composer", "Arranger A");
      assert.equal(duplicate(db, "Example piece", "Composer", "Arranger A", 2), false);
      assert.equal(duplicate(db, "Example piece", "Composer", "", 2), true);
      assert.equal(duplicate(db, "Example piece", "Other composer", ""), false);
      assert.equal(duplicate(db, "Other piece", "Composer", ""), false);
    });
  });
});
