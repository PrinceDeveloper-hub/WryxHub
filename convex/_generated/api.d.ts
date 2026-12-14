/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as emails from "../emails.js";
import type * as files from "../files.js";
import type * as livekit from "../livekit.js";
import type * as messages from "../messages.js";
import type * as resend_send from "../resend/send.js";
import type * as study from "../study.js";
import type * as studyAi from "../studyAi.js";
import type * as studyExtract from "../studyExtract.js";
import type * as workspace from "../workspace.js";
import type * as workspaces from "../workspaces.js";
import type * as zones from "../zones.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  emails: typeof emails;
  files: typeof files;
  livekit: typeof livekit;
  messages: typeof messages;
  "resend/send": typeof resend_send;
  study: typeof study;
  studyAi: typeof studyAi;
  studyExtract: typeof studyExtract;
  workspace: typeof workspace;
  workspaces: typeof workspaces;
  zones: typeof zones;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  resend: import("@convex-dev/resend/_generated/component.js").ComponentApi<"resend">;
};
