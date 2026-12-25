// The journal folder: vault.json plus one encrypted file per day
// (2026-12-25.journal). Each line in a day file is one sealed entry.
const fs = require("node:fs");
const path = require("node:path");
const vault = require("./vault");

const DAY_FILE = /^(\d{4}-\d{2}-\d{2})\.journal$/;

function localDate(date = new Date()) {
  const pad = (number) => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

class JournalStore {
  constructor(directory) {
    this.directory = directory;
    this.privateKey = null; // only in memory, only while unlocked
    this.lockTimer = 0;
  }

  get vaultPath() {
    return path.join(this.directory, "vault.json");
  }

  hasVault() {
    return fs.existsSync(this.vaultPath);
  }

  readVault() {
    return JSON.parse(fs.readFileSync(this.vaultPath, "utf8"));
  }

  create(password) {
    if (this.hasVault()) throw new Error("A journal already exists in this folder.");
    fs.mkdirSync(this.directory, { recursive: true });
    fs.writeFileSync(this.vaultPath, JSON.stringify(vault.createVault(password), null, 2));
    fs.writeFileSync(path.join(this.directory, "README.txt"),
      "This is your encrypted Compass Buddy journal.\r\nOpen it from Compass Buddy (tray menu > Journal) with your password.\r\nThe .journal files can't be read without it.\r\n");
    this.publicKey = null;
  }

  unlock(password, autoLockMinutes = 10) {
    this.privateKey = vault.unlockVault(this.readVault(), password);
    this.touch(autoLockMinutes);
  }

  // Locks again after a few minutes without use.
  touch(autoLockMinutes = 10) {
    clearTimeout(this.lockTimer);
    this.lockTimer = setTimeout(() => this.lock(), autoLockMinutes * 60 * 1000);
    this.lockTimer.unref?.();
  }

  lock() {
    clearTimeout(this.lockTimer);
    this.privateKey = null;
  }

  isUnlocked() {
    return this.privateKey !== null;
  }

  changePassword(oldPassword, newPassword) {
    fs.writeFileSync(this.vaultPath, JSON.stringify(vault.changePassword(this.readVault(), oldPassword, newPassword), null, 2));
  }

  // Writing never needs the password.
  append(entry) {
    if (!this.publicKey) this.publicKey = this.readVault().publicKey;
    const day = localDate(new Date(entry.at || Date.now()));
    fs.appendFileSync(path.join(this.directory, `${day}.journal`), vault.sealEntry(this.publicKey, entry) + "\n");
  }

  listDays() {
    if (!fs.existsSync(this.directory)) return [];
    return fs.readdirSync(this.directory)
      .map((name) => name.match(DAY_FILE)?.[1])
      .filter(Boolean)
      .sort()
      .reverse();
  }

  readDay(day) {
    if (!this.isUnlocked()) throw new Error("The journal is locked.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Bad date.");
    const file = path.join(this.directory, `${day}.journal`);
    if (!fs.existsSync(file)) return [];
    const entries = [];
    for (const line of fs.readFileSync(file, "utf8").split("\n")) {
      if (!line.trim()) continue;
      try {
        entries.push(vault.openEntry(this.privateKey, line));
      } catch {
        // A damaged line (for example, power cut mid-write) is skipped.
      }
    }
    return entries.sort((a, b) => a.at - b.at);
  }
}

module.exports = { JournalStore, localDate };
