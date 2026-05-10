import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const PREFIX = "haenc:v1";

function resolveKeyMaterial() {
  const raw = process.env.HOME_ASSISTANT_TOKEN_ENCRYPTION_KEY?.trim();
  if (!raw) {
    throw new Error("HOME_ASSISTANT_TOKEN_ENCRYPTION_KEY is required for Home Assistant token encryption");
  }
  return createHash("sha256").update(raw).digest();
}

export function encryptHomeAssistantToken(plainText: string) {
  if (!plainText) return "";
  const key = resolveKeyMaterial();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptHomeAssistantToken(value: string) {
  if (!value) return "";
  if (!value.startsWith(`${PREFIX}:`)) return value;
  const key = resolveKeyMaterial();
  const parts = value.split(":");
  if (parts.length !== 5) throw new Error("invalid encrypted Home Assistant token payload");
  const iv = Buffer.from(parts[2], "base64");
  const tag = Buffer.from(parts[3], "base64");
  const encrypted = Buffer.from(parts[4], "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}
