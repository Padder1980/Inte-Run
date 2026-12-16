/**
 * B13 · The coach says each runner's own name (owner, 2026-09-29; design (a) chosen 2026-12-16).
 *
 * The coaches are recorded clips, so they cannot contain an arbitrary name. Design (a): the phone's OWN
 * speech engine says the runner's first name, alone, just before a recorded line at a few moments of the
 * run ("Adam." then "Here we go. Settle into your rhythm."). Free, and nothing leaves the phone. The name
 * is a separate word in a different voice, never spliced mid-sentence.
 *
 * Pure rules only; the page (web/app.ts, coachNameFor / coachSayName) and Swift (CoachAudioService) do
 * the speaking.
 */
import { PERSONAL_PROMPT_TEMPLATES, type PromptDef, type PromptTrigger } from "./coach-prompts.ts";

/**
 * The moments that carry the name. Each is a once-per-run line, so a run hears the name at most four
 * times: a name on every cue becomes wallpaper, and the device voice is a different voice.
 */
export const NAME_TRIGGERS: readonly PromptTrigger[] = ["session-start", "halfway", "final-effort", "session-complete"];

const MAX_NAME_CHARS = 24;

/**
 * The first name as it should be spoken, or "" when there is nothing sayable. Only letters (any
 * alphabet), apostrophes and hyphens: a handle such as "@runner99" or an emoji is not a name, and the
 * speech engine would read it out character by character.
 */
export function spokenFirstName(fullName: string): string {
  const first = String(fullName || "").trim().split(/\s+/)[0] || "";
  if (!first || first.length > MAX_NAME_CHARS) return "";
  if (!/^[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*$/u.test(first)) return "";
  return first;
}

const PERSONAL_IDS = new Set(PERSONAL_PROMPT_TEMPLATES.map((p) => p.id));

/**
 * The name to say before this line, or "". Never before a line that already names someone (a personal
 * pack's "Run this one home for {name}"): two names in one breath is confusing.
 */
export function nameBeforePrompt(
  prompt: Pick<PromptDef, "id" | "trigger" | "text"> | null | undefined,
  opts: { enabled: boolean; name: string },
): string {
  if (!prompt || !opts || !opts.enabled) return "";
  if (NAME_TRIGGERS.indexOf(prompt.trigger) < 0) return "";
  if (PERSONAL_IDS.has(prompt.id) || String(prompt.text || "").indexOf("{name}") >= 0) return "";
  return spokenFirstName(opts.name);
}

/** The few fields of a SpeechSynthesisVoice this needs. */
export interface VoiceLike { lang: string; localService: boolean; name?: string }

/**
 * The browser voice to say the name with — an ON-DEVICE one only, or null. Some browsers offer network
 * voices (Chrome's "Google UK English" ones are spoken by Google's servers), and with one of those the
 * runner's name would leave the phone. No on-device voice means no name, never a network one.
 */
export function onDeviceNameVoice<V extends VoiceLike>(voices: readonly V[]): V | null {
  const local = (voices || []).filter((v) => v && v.localService === true);
  return local.find((v) => /en[-_]GB/i.test(v.lang)) || local.find((v) => /^en/i.test(v.lang)) || null;
}
