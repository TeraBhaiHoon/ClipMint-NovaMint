import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Default in-memory incremental cache is sufficient for this dashboard; add an
// R2 cache override here only if server-side ISR/caching is introduced.
export default defineCloudflareConfig({});
