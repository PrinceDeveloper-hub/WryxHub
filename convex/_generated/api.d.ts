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
import type * as calls from "../calls.js";
import type * as chat from "../chat.js";
import type * as emails from "../emails.js";
import type * as files from "../files.js";
import type * as friends from "../friends.js";
import type * as http from "../http.js";
import type * as inbox from "../inbox.js";
import type * as jamendo from "../jamendo.js";
import type * as lib_callSecurity from "../lib/callSecurity.js";
import type * as lib_crews from "../lib/crews.js";
import type * as lib_ownerKey from "../lib/ownerKey.js";
import type * as lib_signalRetention from "../lib/signalRetention.js";
import type * as lib_userHelpers from "../lib/userHelpers.js";
<<<<<<< HEAD
import type * as parties from "../parties.js";
=======
import type * as music from "../music.js";
>>>>>>> e3e4e4885e329167d98a83da1aa1e269bfd8e5f7
import type * as resend_send from "../resend/send.js";
import type * as signaling from "../signaling.js";
import type * as study from "../study.js";
import type * as users from "../users.js";
import type * as voiceChannels from "../voiceChannels.js";
import type * as watchParty from "../watchParty.js";
import type * as workspace from "../workspace.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  calls: typeof calls;
  chat: typeof chat;
  emails: typeof emails;
  files: typeof files;
  friends: typeof friends;
  http: typeof http;
  inbox: typeof inbox;
  jamendo: typeof jamendo;
  "lib/callSecurity": typeof lib_callSecurity;
  "lib/crews": typeof lib_crews;
  "lib/ownerKey": typeof lib_ownerKey;
  "lib/signalRetention": typeof lib_signalRetention;
  "lib/userHelpers": typeof lib_userHelpers;
<<<<<<< HEAD
  parties: typeof parties;
=======
  music: typeof music;
>>>>>>> e3e4e4885e329167d98a83da1aa1e269bfd8e5f7
  "resend/send": typeof resend_send;
  signaling: typeof signaling;
  study: typeof study;
  users: typeof users;
  voiceChannels: typeof voiceChannels;
  watchParty: typeof watchParty;
  workspace: typeof workspace;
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
