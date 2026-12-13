import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { makeAdminHandler } from "./handler.js";
Deno.serve(
  makeAdminHandler({
    // Public candidate destination; secrets remain exclusively in Edge runtime.
    getEnv: (key) => Deno.env.get(key) ?? ({
      CAPO_ALLOWED_ORIGIN: "https://aliasjohel.github.io",
      CAPO_APP_URL: "https://aliasjohel.github.io/capo-auditorias-candidata/",
    })[key],
    createClient,
  }),
);
