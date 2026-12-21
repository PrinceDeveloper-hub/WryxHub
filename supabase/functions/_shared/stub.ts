// Runtime stubs for the ported backend handlers.
// The handlers were written for Convex's function/validator API. The Supabase
// API function runs the same handler bodies against PostgreSQL through the
// document adapter in ../db.ts. Validators are declarative metadata only here.

/* deno-lint-ignore no-explicit-any */
export type Doc<T extends string = string> = any;
export type Id<T extends string = string> = string;

// deno-lint-ignore no-explicit-any
export type QueryCtx = { db: any; auth: any; storage?: any };
// deno-lint-ignore no-explicit-any
export type MutationCtx = { db: any; auth: any; storage?: any };

export class ConvexError extends Error {
  data?: unknown;
  constructor(message: string, data?: unknown) {
    super(message);
    this.name = 'ConvexError';
    this.data = data;
  }
}

type Handler = (ctx: any, args: any) => Promise<any> | any;

export interface FunctionRef {
  kind: 'query' | 'mutation';
  handler: Handler;
}

export function query(def: { args?: unknown; handler: Handler }): FunctionRef {
  return { kind: 'query', handler: def.handler };
}
export function mutation(def: { args?: unknown; handler: Handler }): FunctionRef {
  return { kind: 'mutation', handler: def.handler };
}
export const internalQuery = query;
export const internalMutation = mutation;

export function httpAction(handler: Handler) {
  return { kind: 'http' as const, handler };
}

// Validator chain stub: every validator constructor returns a chainable object.
// deno-lint-ignore no-explicit-any
const validator: any = new Proxy(
  {},
  {
    get() {
      return () => validator;
    },
  },
);

export const v = validator;

// Minimal httpRouter stub used only if a router-shaped module is imported.
export function httpRouter() {
  return { route() {}, routePrefix() {} };
}
