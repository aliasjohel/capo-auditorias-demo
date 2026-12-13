import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { makeAdminHandler } from "./handler.js";
Deno.serve(
  makeAdminHandler({
    // Non-secret local acceptance defaults; deployments can override explicitly.
    getEnv: (key) => Deno.env.get(key) ?? ({
      CAPO_ALLOWED_ORIGIN: "http://127.0.0.1:4174",
      CAPO_APP_URL: "http://127.0.0.1:4174/",
    })[key],
    createClient,
  }),
);
