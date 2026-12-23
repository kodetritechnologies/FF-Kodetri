import "server-only";
import { connectDb } from "@/lib/db";
import { saveSetting } from "@/lib/settings";
import { Setting } from "@/models/Setting";
import { cleanRegisterFields, REGISTER_FORM_SETTING, type RegisterField } from "./register-form-def";

/** The extra sign-up fields chosen in Settings → Customer Register Form (cleaned again on read). */
export async function getRegisterFields(): Promise<RegisterField[]> {
  await connectDb();
  const doc = await Setting.findOne({ key: REGISTER_FORM_SETTING }).lean();
  const result = cleanRegisterFields(doc?.value ?? []);
  return "fields" in result ? result.fields : [];
}

export async function saveRegisterFields(fields: RegisterField[]): Promise<void> {
  await saveSetting(REGISTER_FORM_SETTING, fields);
}
