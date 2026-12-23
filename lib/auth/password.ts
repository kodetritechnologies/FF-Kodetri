import bcrypt from "bcryptjs";
import { z } from "zod";
import { getEnv } from "@/lib/config/env";

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(128, "Use at most 128 characters")
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/[0-9]/, "Include at least one number");

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, getEnv().BCRYPT_ROUNDS);
}

// A real hash of a random value. Comparing against it when the account does not exist keeps
// the response time the same, so timing does not reveal which emails are registered.
const DUMMY_HASH = "$2b$12$/yTzmu/NJk7xq.XEf0PheezpTw0FZyq640rhX7UsaNVHdc5b30OSa";

export async function verifyPassword(password: string, hash: string | undefined): Promise<boolean> {
  if (!hash) {
    await bcrypt.compare(password, DUMMY_HASH);
    return false;
  }
  return bcrypt.compare(password, hash);
}
