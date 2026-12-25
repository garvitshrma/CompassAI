// Encryption for the journal. Like a locked mailbox: the app can drop new
// entries in at any time (public key), but only your password opens it
// (private key, itself encrypted with a key derived from the password).
//
// - Each entry: a fresh AES-256-GCM key encrypts the entry, and RSA-OAEP
//   (public key) wraps that AES key.
// - The private key is encrypted with AES-256-GCM using scrypt(password).
// - The password is never stored. Forget it and the journal can't be opened.
const crypto = require("node:crypto");

const KDF = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const b64 = (buffer) => Buffer.from(buffer).toString("base64");
const unb64 = (text) => Buffer.from(text, "base64");

class WrongPasswordError extends Error {
  constructor() {
    super("That password is not right.");
  }
}

function deriveKey(password, salt, kdf = KDF) {
  return crypto.scryptSync(String(password).normalize("NFKC"), salt, 32, { N: kdf.N, r: kdf.r, p: kdf.p, maxmem: KDF.maxmem });
}

function aesEncrypt(key, plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return { iv: b64(iv), tag: b64(cipher.getAuthTag()), data: b64(data) };
}

function aesDecrypt(key, sealed) {
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, unb64(sealed.iv));
  decipher.setAuthTag(unb64(sealed.tag));
  return Buffer.concat([decipher.update(unb64(sealed.data)), decipher.final()]);
}

function lockPrivateKey(privateKeyPem, password) {
  const salt = crypto.randomBytes(16);
  return {
    kdf: { name: "scrypt", salt: b64(salt), N: KDF.N, r: KDF.r, p: KDF.p },
    privateKey: aesEncrypt(deriveKey(password, salt), Buffer.from(privateKeyPem)),
  };
}

// Creates the vault description saved as vault.json (contains no secrets in
// readable form).
function createVault(password) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 3072,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  return { version: 1, createdAt: new Date().toISOString(), publicKey, ...lockPrivateKey(privateKey, password) };
}

function unlockVault(vault, password) {
  const salt = unb64(vault.kdf.salt);
  try {
    const pem = aesDecrypt(deriveKey(password, salt, vault.kdf), vault.privateKey);
    return crypto.createPrivateKey(pem);
  } catch {
    throw new WrongPasswordError();
  }
}

function changePassword(vault, oldPassword, newPassword) {
  const privateKey = unlockVault(vault, oldPassword);
  const pem = privateKey.export({ type: "pkcs8", format: "pem" });
  return { ...vault, ...lockPrivateKey(pem, newPassword) };
}

// One journal entry -> one line of text.
function sealEntry(publicKeyPem, entry) {
  const dataKey = crypto.randomBytes(32);
  const sealed = aesEncrypt(dataKey, Buffer.from(JSON.stringify(entry)));
  const wrapped = crypto.publicEncrypt(
    { key: publicKeyPem, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
    dataKey,
  );
  return JSON.stringify({ k: b64(wrapped), ...sealed });
}

function openEntry(privateKey, line) {
  const sealed = JSON.parse(line);
  const dataKey = crypto.privateDecrypt(
    { key: privateKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
    unb64(sealed.k),
  );
  return JSON.parse(aesDecrypt(dataKey, sealed).toString("utf8"));
}

module.exports = { WrongPasswordError, createVault, unlockVault, changePassword, sealEntry, openEntry };
