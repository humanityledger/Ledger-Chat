/** lib/assistant/types.ts: a conversation as this device keeps it. */
import type { ModelId } from './models';

/** Who wrote a message: 0 is the person themselves; the others are numbered, never named. */
export interface Said { text: string; who: number }
/** The message picked in a chat, and those just before it when the person adds them. */
export interface Quote { text: string; mine: boolean; before?: Said[] }
export interface FileMeta { id: string; kind: 'image' | 'pdf'; name: string; mime: string; size: number; /** Guessed at first; for a document, Anthropic's own count from its first question on. */ tokens: number; counted?: boolean; width?: number; height?: number }
export interface Source { url: string; title: string }
/** How an answer ended. "cut": it reached its ceiling. "stopped": the person stopped it. "broken": the line dropped. */
export type Ending = 'done' | 'cut' | 'stopped' | 'broken' | 'refused';

export interface UserTurn { role: 'user'; text: string; quote?: Quote; files?: FileMeta[]; at: number }
export interface AgentTurn { role: 'assistant'; text: string; sources: Source[]; model: ModelId; micro: number; ending: Ending; at: number }
export type Turn = UserTurn | AgentTurn;

export interface Chat { id: string; at: number; turns: Turn[] }
export interface Prefs { consent: number; model: ModelId; cap: number; search: boolean; about: string }
