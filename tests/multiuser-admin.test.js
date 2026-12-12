import test from "node:test";
import assert from "node:assert/strict";
import { makeAdminHandler } from "../supabase/functions/capo-admin/handler.js";
const origin = "https://capo.example.test",
  url = "https://pvbrrjaceohzievqhqjp.supabase.co";
const body = {
  target: "other",
  display: "Colaborador sintético",
  role: "auditor",
  active: false,
  branches: [],
};
function setup({
  role = "admin",
  active = true,
  userError = null,
  project = url,
  appUrl = origin + "/capo-v2/",
} = {}) {
  const calls = [];
  const caller = {
    auth: {
      getUser: async () => ({
        data: { user: { id: "admin" } },
        error: userError,
      }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({ single: async () => ({ data: { role, active } }) }),
      }),
    }),
    rpc: async (name, args) => {
      calls.push({ name, args });
      return {};
    },
  };
  const server = {
    auth: {
      admin: {
        updateUserById: async (target, args) => {
          calls.push({ target, args });
          return {};
        },
        inviteUserByEmail: async (email, options) => {
          calls.push({ email, options });
          return { data: { user: { id: "new" } } };
        },
      },
    },
  };
  return {
    calls,
    handler: makeAdminHandler({
      getEnv: (name) =>
        ({
          CAPO_ALLOWED_ORIGIN: origin,
          CAPO_APP_URL: appUrl,
          SUPABASE_URL: project,
          SUPABASE_ANON_KEY: "public",
          SUPABASE_SERVICE_ROLE_KEY: "server-only",
        })[name],
      createClient: (_, key) => (key === "server-only" ? server : caller),
    }),
  };
}
function req(value = body, requestOrigin = origin, auth = true) {
  return new Request(origin + "/capo-admin", {
    method: "POST",
    headers: {
      Origin: requestOrigin,
      "Content-Type": "application/json",
      ...(auth ? { Authorization: "Bearer synthetic" } : {}),
    },
    body: JSON.stringify(value),
  });
}
test("función administrativa: origen, proyecto, sesión, rol y permisos propios se validan antes de Auth Admin", async () => {
  for (const options of [
    { role: "auditor" },
    { role: "direction" },
    { active: false },
    { userError: { status: 401 } },
    { project: "https://otro.supabase.co" },
    { appUrl: null },
    { appUrl: "https://otro.example.test/" },
    { appUrl: origin + "/capo-v2/?secret=x" },
    { appUrl: origin + "/capo-v2" },
  ]) {
    const s = setup(options);
    assert.ok((await s.handler(req())).status >= 400);
    assert.equal(s.calls.length, 0);
  }
  const s = setup();
  assert.equal(
    (await s.handler(req(body, "https://otro.example.test"))).status,
    403,
  );
  assert.equal((await s.handler(req(body, origin, false))).status, 401);
  assert.equal(
    (await s.handler(req({ ...body, target: "admin" }))).status,
    403,
  );
  assert.equal(s.calls.length, 0);
});
test("desactivar revoca RLS antes del bloqueo Auth; invitar valida datos y no expone secretos", async () => {
  const s = setup();
  let result = await s.handler(req());
  assert.equal(result.status, 200);
  assert.equal(s.calls[0].name, "capo_set_member");
  assert.equal(s.calls[0].args.enabled, false);
  assert.equal(s.calls[1].args.ban_duration, "876000h");
  assert.ok(!(await result.text()).includes("server-only"));
  const invite = setup();
  result = await invite.handler(
    req({
      ...body,
      target: null,
      email: "sintetico@example.test",
      active: true,
    }),
  );
  assert.equal(result.status, 200);
  assert.equal(invite.calls[0].email, "sintetico@example.test");
  assert.equal(invite.calls[0].options.redirectTo, origin + "/capo-v2/");
  assert.equal(invite.calls.at(-1).args.target, "new");
  assert.equal(
    (await setup().handler(req({ ...body, role: "superuser" }))).status,
    400,
  );
});
