"use strict";

const { randomBytes } = require("node:crypto");
const { fail, plainObject, installId, oneOf } = require("./validate");
const { realmKey, FACTIONS, REALM, CHARACTER } = require("./validate-live");
const catalog = require("./solo-notice-catalog.json");

const TTL = 20 * 60_000, RETENTION = 14 * 86_400_000;
const ID = /^[0-9a-f]{24}$/u;
const EXTRAS = {
  browse: [], publish: ["consent", "questId", "contact"], remove: ["id"], block: ["id"], report: ["id", "reason"],
};
const ACTIVITIES = ["quest","elite","explore","dungeon","gather","craft"];
const bounty = p => p === "bounty" || p === "volunteer";
const REASONS = ["spam", "harassment", "wrong-objective"];
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS solo_notices (
    id TEXT PRIMARY KEY, install TEXT NOT NULL UNIQUE,
    realm TEXT NOT NULL, realm_key TEXT NOT NULL, faction TEXT NOT NULL,
    contact TEXT NOT NULL, quest INTEGER NOT NULL, zone INTEGER NOT NULL, expires INTEGER NOT NULL
  ) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS solo_notices_zone ON solo_notices(realm_key, faction, zone, expires);
  CREATE TABLE IF NOT EXISTS solo_notice_blocks (
    source TEXT NOT NULL, target TEXT NOT NULL, PRIMARY KEY (source, target)
  ) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS solo_notice_reports (
    notice TEXT NOT NULL, reporter TEXT NOT NULL, author TEXT NOT NULL,
    quest INTEGER NOT NULL, zone INTEGER NOT NULL, reason TEXT NOT NULL, at INTEGER NOT NULL, closed INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (notice, reporter)
  ) WITHOUT ROWID;
`;
const matches = (s, re) => typeof s === "string" && re.test(s);

function parse(raw) {
  const action = raw?.action;
  if (typeof action !== "string" || !Object.hasOwn(EXTRAS, action)) fail("action", "unknown notice action");
  const keys = ["schema", "installId", "action", "realm", "faction", "mapId", ...EXTRAS[action]];
  if(action==="publish" && bounty(raw.purpose))keys.push("activity","minutes","band");
  plainObject(raw, "", action === "publish" ? [...keys, "purpose"] : keys, keys);
  if (raw.schema !== 1) fail("schema", "must be 1");
  if (!matches(raw.realm, REALM)) fail("realm", "has an invalid format");
  if (!Number.isSafeInteger(raw.mapId) || !Object.hasOwn(catalog.zones, raw.mapId)) fail("mapId", "requires a supported outdoor zone");
  const faction = oneOf(raw.faction, "faction", FACTIONS);
  const result = { action, installId: installId(raw.installId), realm: raw.realm, faction, mapId: raw.mapId };
  if (action === "publish") {
    const record = Number.isSafeInteger(raw.questId) && catalog.quests[raw.questId];
    if (!record || !record[1].includes(raw.mapId) || (record[2].length && !record[2].includes(faction)))
      fail("questId", "requires a recorded objective in that zone");
    if (raw.consent !== true) fail("consent", "must be true");
    if (!matches(raw.contact, CHARACTER)) fail("contact", "has an invalid format");
    if (Object.hasOwn(raw, "purpose")) result.purpose = oneOf(raw.purpose, "purpose", ["mentor", "learner", "bounty", "volunteer"]);
    if(bounty(result.purpose)){
      result.activity=oneOf(raw.activity,"activity",ACTIVITIES);
      if(![10,15,20].includes(raw.minutes))fail("minutes","choose 10, 15 or 20");
      if(!Number.isInteger(raw.band) || raw.band<1 || raw.band>56 || raw.band%5!==1)fail("band","invalid five-level group");
      result.minutes=raw.minutes;
      result.band=raw.band;
    }
    Object.assign(result, { questId: raw.questId, contact: raw.contact });
  } else if (action !== "browse") {
    if (!matches(raw.id, ID)) fail("id", "has an invalid format");
    result.id = raw.id;
    if (action === "report") result.reason = oneOf(raw.reason, "reason", REASONS);
  }
  return result;
}

function publicRow(row) {
  if (!row || !catalog.quests[row.quest]?.[1].includes(row.zone)) return null;
  const [purpose,activity,minutes,band]=(row.purpose||"").split(":");
  const info=bounty(purpose)?{purpose,activity,minutes:Number(minutes),band:Number(band)}:purpose?{purpose}:{};
  return { ...info, id: row.id, title: catalog.quests[row.quest][0], questId: row.quest,
    mapId: row.zone, realm: row.realm, contact: row.contact, expiresAt: row.expires };
}

class SoloNotices {
  constructor(store) {
    this.sql = store.guilds;
    store.db.exec(SCHEMA);
    if (!store.db.prepare("PRAGMA table_info(solo_notices)").all().some(c => c.name === "purpose"))
      store.db.exec("ALTER TABLE solo_notices ADD COLUMN purpose TEXT");
  }

  publish(install, v, now, cap) {
    this.prune(now);
    const existing = this.sql.get("SELECT id FROM solo_notices WHERE install = ?", install);
    if (!existing && this.sql.get("SELECT count(*) AS n FROM solo_notices").n >= cap) return null;
    const id = randomBytes(12).toString("hex");
    // Only validated enums and bounded integers go into the optional legacy column.
    const intent=bounty(v.purpose)?[v.purpose,v.activity,v.minutes,v.band].join(":"):v.purpose??null;
    this.sql.run(`INSERT INTO solo_notices(id, install, realm, realm_key, faction, contact, quest, zone, expires, purpose)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(install) DO UPDATE SET
      id = excluded.id, realm = excluded.realm, realm_key = excluded.realm_key, faction = excluded.faction,
      purpose = excluded.purpose, contact = excluded.contact, quest = excluded.quest, zone = excluded.zone, expires = excluded.expires`,
    id, install, v.realm, realmKey(v.realm), v.faction, v.contact, v.questId, v.mapId, now + (v.minutes ? v.minutes * 60000 : TTL), intent);
    return this.browse(install, v, now);
  }

  browse(install, v, now) {
    const mine = this.sql.get("SELECT * FROM solo_notices WHERE install = ? AND expires > ?", install, now);
    const rows = this.sql.all(`SELECT n.* FROM solo_notices n
      WHERE n.realm_key = ? AND n.faction = ? AND n.zone = ? AND n.expires > ? AND n.install <> ?
      AND NOT EXISTS(SELECT 1 FROM blocked b WHERE b.install = n.install)
      AND NOT EXISTS(SELECT 1 FROM solo_notice_blocks b WHERE (b.target = n.install AND b.source = ?) OR (b.source = n.install AND b.target = ?))
      AND NOT EXISTS(SELECT 1 FROM solo_notice_reports r WHERE r.notice = n.id AND r.reporter = ?)
      ORDER BY n.expires DESC, n.id LIMIT 30`, realmKey(v.realm), v.faction, v.mapId, now, install, install, install, install);
    return { mine: publicRow(mine), notices: rows.map(publicRow).filter(Boolean) };
  }

  change(install, v, now, reportCap) {
    if (v.action === "remove") return this.sql.run("DELETE FROM solo_notices WHERE id = ? AND install = ?", v.id, install).changes > 0;
    const notice = this.sql.get(`SELECT * FROM solo_notices WHERE id = ? AND realm_key = ? AND faction = ? AND zone = ?
      AND expires > ? AND install <> ?`, v.id, realmKey(v.realm), v.faction, v.mapId, now, install);
    if (!notice) return false;
    if (v.action === "block") {
      if (this.sql.get("SELECT count(*) AS n FROM solo_notice_blocks WHERE source = ?", install).n >= 200) return "full";
      this.sql.run("INSERT OR IGNORE INTO solo_notice_blocks(source, target) VALUES (?, ?)", install, notice.install);
    } else {
      this.prune(now);
      if (this.sql.get("SELECT count(*) AS n FROM solo_notice_reports").n >= reportCap) return "full";
      this.sql.run(`INSERT OR IGNORE INTO solo_notice_reports(notice, reporter, author, quest, zone, reason, at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`, notice.id, install, notice.install, notice.quest, notice.zone, v.reason, now);
    }
    return true;
  }

  prune(now) {
    this.sql.run("DELETE FROM solo_notices WHERE expires <= ?", now);
    this.sql.run("DELETE FROM solo_notice_reports WHERE at <= ?", now - RETENTION);
  }

  purgeInstall(install) {
    this.sql.run("DELETE FROM solo_notices WHERE install = ?", install);
    this.sql.run("DELETE FROM solo_notice_blocks WHERE source = ? OR target = ?", install, install);
    this.sql.run("DELETE FROM solo_notice_reports WHERE reporter = ? OR author = ?", install, install);
  }

  adminReports(now) {
    return this.sql.all(`SELECT notice, author, quest, zone, reason, max(at) AS at, count(*) AS reports
      FROM solo_notice_reports WHERE closed = 0 AND at > ? GROUP BY notice, reason ORDER BY at DESC LIMIT 100`,
    now - RETENTION).map(row => ({ ...row, title: catalog.quests[row.quest]?.[0] || `Quest ${row.quest}`, place: catalog.zones[row.zone] }));
  }

  moderate(id, action, now, store) {
    const row = this.sql.get("SELECT author FROM solo_notice_reports WHERE notice = ? AND closed = 0 AND at > ?", id, now - RETENTION);
    if (!row) return null;
    if (action === "block") {
      store.blockInstall(row.author, now);
      this.sql.run("DELETE FROM solo_notices WHERE install = ?", row.author);
    } else if (action === "remove") {
      this.sql.run("DELETE FROM solo_notices WHERE id = ?", id);
    }
    this.sql.run("UPDATE solo_notice_reports SET closed = 1 WHERE notice = ?", id);
    return row;
  }
}

module.exports = { SoloNotices, parse };
