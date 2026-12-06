import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// `defineCloudflareConfig` only forwards a fixed set of keys, so spread its
// result and add `buildCommand` at the top level. OpenNext's default is
// `npm run build`, which now runs OpenNext itself — that would recurse.
// `next build` is the actual Next compile step OpenNext needs.
const cloudflare = defineCloudflareConfig({});

export default {
  ...cloudflare,
  buildCommand: "next build",
};
