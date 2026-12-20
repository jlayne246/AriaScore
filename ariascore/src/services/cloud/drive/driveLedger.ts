import type { SQLiteDatabase } from "expo-sqlite";
import { scopeKey, type CloudScope } from "../outbox";
import type { DriveIdLedger } from "./GoogleDriveProvider";

export async function createDriveLedger(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS cloud_drive_ids (
      scope TEXT NOT NULL, logical_key TEXT NOT NULL, hash TEXT NOT NULL, drive_id TEXT NOT NULL,
      PRIMARY KEY(scope, logical_key)
    );
    CREATE TABLE IF NOT EXISTS cloud_drive_observed (
      scope TEXT NOT NULL, drive_id TEXT NOT NULL, PRIMARY KEY(scope, drive_id)
    );
  `);
}

export class SQLiteDriveLedger implements DriveIdLedger {
  private readonly scope: string;
  constructor(private readonly db: SQLiteDatabase, scope: CloudScope) {
    this.scope = scopeKey(scope);
  }
  async reserve(key: string, hash: string, generate: () => Promise<string>): Promise<string> {
    const read = () => this.db.getFirstAsync<{ hash: string; drive_id: string }>(
      "SELECT hash, drive_id FROM cloud_drive_ids WHERE scope=? AND logical_key=?", this.scope, key);
    let row = await read();
    if (!row) {
      const id = await generate();
      await this.db.runAsync(
        "INSERT INTO cloud_drive_ids(scope, logical_key, hash, drive_id) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING",
        this.scope, key, hash, id);
      row = await read();
    }
    if (!row || row.hash !== hash) throw new Error("Divergent immutable Drive object");
    return row.drive_id;
  }
  async observe(objectId: string): Promise<void> {
    await this.db.runAsync("INSERT INTO cloud_drive_observed(scope, drive_id) VALUES (?, ?) ON CONFLICT DO NOTHING", this.scope, objectId);
  }
  async knows(objectId: string): Promise<boolean> {
    return !!await this.db.getFirstAsync("SELECT drive_id FROM cloud_drive_observed WHERE scope=? AND drive_id=?", this.scope, objectId);
  }
}
