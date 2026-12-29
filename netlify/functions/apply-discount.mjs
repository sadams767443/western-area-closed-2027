import { codeIsValid, json, readJson } from '../lib/entries.mjs';

// Only for showing the free player on the form. save-entry checks the code again.
export default async req => json({ valid: codeIsValid((await readJson(req)).code) });
