// lib/logger.ts
// Structured logger with strict PII scrubbing (supports standard and Pino/Bunyan style signatures)

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

import { scrub, scrubText } from './ops/scrub';

/** 24 Dec 2026: the second argument was written as it came, so an address in it reached the log whole. Everything passes lib/ops/scrub.ts now. */
function scrubPII(input: any): string {
  if (input === null || input === undefined) return '';
  return scrubText(input instanceof Error ? input.message : typeof input === 'string' ? input : JSON.stringify(scrub(input)) ?? '');
}

function normalizeLogArgs(arg1: any, arg2?: any) {
  let message = '';
  let metaObj: Record<string, any> = {};

  if (typeof arg1 === 'string') {
    message = arg1;
    if (arg2 && typeof arg2 === 'object') {
      metaObj = arg2;
    }
  } else if (typeof arg1 === 'object' && arg1 !== null) {
    if (typeof arg2 === 'string') {
      message = arg2;
      metaObj = arg1;
    } else {
      message = arg1.message || arg1.msg || '';
      metaObj = arg1;
    }
  } else {
    message = String(arg1 || '');
  }

  const safe = metaObj instanceof Error ? { error: scrub(metaObj) } : scrub(metaObj);
  return { message: scrubPII(message), meta: (safe && typeof safe === 'object' ? safe : {}) as Record<string, any> };
}

export const logger = {
  debug: (arg1: any, arg2?: any) => {
    if (process.env.NODE_ENV !== 'production') {
      const { message, meta } = normalizeLogArgs(arg1, arg2);
      console.debug(`[DEBUG] ${message}`, Object.keys(meta).length ? meta : '');
    }
  },
  info: (arg1: any, arg2?: any) => {
    const { message, meta } = normalizeLogArgs(arg1, arg2);
    console.info(JSON.stringify({ ...meta, level: 'info', msg: message, ts: new Date().toISOString() }));
  },
  warn: (arg1: any, arg2?: any) => {
    const { message, meta } = normalizeLogArgs(arg1, arg2);
    console.warn(JSON.stringify({ ...meta, level: 'warn', msg: message, ts: new Date().toISOString() }));
  },
  error: (arg1: any, arg2?: any) => {
    const { message, meta } = normalizeLogArgs(arg1, arg2);
    console.error(JSON.stringify({ ...meta, level: 'error', msg: message, ts: new Date().toISOString() }));
  },
};
