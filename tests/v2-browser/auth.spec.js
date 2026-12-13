import { test, expect } from "@playwright/test";
const user = "10000000-0000-4000-8000-000000000001";
async function mock(context, role = "admin") {
  const outbound = [];
  const records = [];
  await context.routeWebSocket(/supabase\.co/, (ws) => ws.close());
  await context.route("https://**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.hostname !== "pvbrrjaceohzievqhqjp.supabase.co") {
      outbound.push(url.origin);
      return route.abort();
    }
    const identity = {
      id: user,
      aud: "authenticated",
      email: "synthetic@example.test",
      role: "authenticated",
      app_metadata: {},
      user_metadata: {},
      identities: [],
    };
    let value;
    if (["/auth/v1/token", "/auth/v1/verify"].includes(url.pathname)) {
      const body = req.postDataJSON();
      if (body.password === "wrong")
        return route.fulfill({
          status: 400,
          json: {
            error: "invalid_grant",
            error_description: "Invalid credentials",
          },
        });
      const jwt = [
        { alg: "HS256", typ: "JWT" },
        {
          sub: user,
          role: "authenticated",
          aud: "authenticated",
          exp: Math.floor(Date.now() / 1000) + 3600,
        },
        "c3ludGhldGlj",
      ]
        .map((v, i) =>
          i < 2 ? Buffer.from(JSON.stringify(v)).toString("base64url") : v,
        )
        .join(".");
      value = {
        access_token: jwt,
        refresh_token: "synthetic-refresh",
        token_type: "bearer",
        expires_in: 3600,
        user: identity,
      };
    } else if (url.pathname === "/auth/v1/user") value = identity;
    else if (url.pathname === "/auth/v1/recover") value = {};
    else if (url.pathname === "/auth/v1/logout")
      return route.fulfill({ status: 204 });
    else if (url.pathname === "/rest/v1/capo_members")
      value = [
        { user_id: user, display_name: "Cuenta sintética", role, active: true },
      ];
    else if (url.pathname === "/rest/v1/capo_branch_access") value = [];
    else if (url.pathname === "/rest/v1/capo_records") value = records;
    else if (url.pathname === "/rest/v1/rpc/capo_usage")
      value = { storageBytes: 0, storageObjects: 0, recordsBytes: 0 };
    else throw Error("Solicitud no prevista en prueba local: " + url.pathname);
    return route.fulfill({ status: 200, json: value });
  });
  return { outbound };
}
for (const type of ["invite", "recovery"]) {
  test(`correo predeterminado ${type}: acepta sesión implícita con cliente PKCE`, async ({page,context}) => {
    await mock(context, "auditor");
    await page.goto('/');
    const session = await page.evaluate(async () => (await fetch('https://pvbrrjaceohzievqhqjp.supabase.co/auth/v1/token?grant_type=password', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:'synthetic-password'})})).json());
    const fragment = new URLSearchParams({access_token:session.access_token,refresh_token:session.refresh_token,type,token_type:'bearer',expires_in:'3600'});
    await page.goto('about:blank');
    await page.goto('/#'+fragment);
    await expect(page.getByRole('heading',{name:'Establecer contraseña'})).toBeVisible();
    await expect(page).not.toHaveURL(/access_token|refresh_token/);
    await page.getByLabel('Contraseña nueva').fill('synthetic-new-password-123');
    await page.getByRole('button',{name:'Guardar contraseña'}).click();
    await expect(page.getByRole('heading',{name:'Cada control cuenta.'})).toBeVisible();
  });
  test(`enlace ${type}: contraseña nueva, token retirado y sesión autorizada`, async ({page,context}) => {
    await mock(context, "auditor");
    await page.goto(`/#token_hash=synthetic-single-use&type=${type}`);
    await expect(page.getByRole('heading',{name:'Establecer contraseña'})).toBeVisible();
    await expect(page).not.toHaveURL(/token_hash/);
    await page.getByLabel('Contraseña nueva').fill('synthetic-new-password-123');
    await page.getByRole('button',{name:'Guardar contraseña'}).click();
    await expect(page.getByRole('heading',{name:'Cada control cuenta.'})).toBeVisible();
  });
}
test('enlace vencido vuelve al acceso sin conservar token en URL', async ({page,context}) => {
  await mock(context);
  await context.route('**/auth/v1/verify', route => route.fulfill({status:403,json:{error_code:'otp_expired',msg:'Expired'}}));
  await page.goto('/#token_hash=synthetic-expired&type=invite');
  await expect(page.locator('#capo-login')).toBeVisible();
  await expect(page.locator('#auth-status')).toContainText('venció');
  await expect(page).not.toHaveURL(/token_hash/);
});
async function login(page) {
  await page.getByLabel("Correo electrónico").fill("synthetic@example.test");
  await page
    .getByLabel("Contraseña", { exact: true })
    .fill("synthetic-password");
  await page
    .getByRole("button", { name: "Iniciar sesión", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Cada control cuenta." }),
  ).toBeVisible();
}
test("acceso privado, recuperación, sesión persistente y separación de la DEMO", async ({
  page,
  context,
}, info) => {
  const m = await mock(context);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /2.0 candidata/ }),
  ).toBeVisible();
  await page.getByLabel("Correo electrónico").fill("synthetic@example.test");
  await page.getByRole("button", { name: "Recuperar contraseña" }).click();
  await expect(page.locator("#auth-status")).toContainText(
    "Si la cuenta está autorizada",
  );
  await page.getByLabel("Contraseña", { exact: true }).fill("wrong");
  await page
    .getByRole("button", { name: "Iniciar sesión", exact: true })
    .click();
  await expect(page.locator("#auth-status")).toContainText("credenciales");
  await login(page);
  await expect(page.locator("#capo-cloud")).toContainText("Cuenta sintética");
  const local = await page.evaluate(async () => {
    const { AccountStore } = await import("/src/multiuser/local.js");
    const { PROJECT_REF } = await import("/src/multiuser/model.js");
    const store = new AccountStore(
      PROJECT_REF,
      "10000000-0000-4000-8000-000000000001",
      null,
    );
    const value = await store.read();
    store.lock();
    return value;
  });
  expect(local.controls).toEqual([]);
  expect(local.sectors).toEqual([]);
  expect(local.branches).toEqual([]);
  expect(local.audits).toEqual([]);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Cada control cuenta." }),
  ).toBeVisible();
  const databases = await page.evaluate(() => indexedDB.databases());
  expect(databases.map((d) => d.name)).not.toContain("capo-auditorias-demo");
  expect(m.outbound).toEqual([]);
  await page.locator("#capo-cloud summary").click();
  await page
    .getByRole("button", { name: "Recuperar cambios pendientes", exact: true })
    .click();
  const pendingDownload = page.waitForEvent("download");
  await page
    .getByRole("button", {
      name: "Descargar copia de recuperación",
      exact: true,
    })
    .click();
  const recoveryFile = await pendingDownload;
  const recovery = JSON.parse(
    await (
      await import("node:fs/promises")
    ).readFile(await recoveryFile.path(), "utf8"),
  );
  expect(recovery.format).toBe("capo-account-recovery");
  expect(recovery.userId).toBe(user);
  expect(recovery.workspace.pending).toEqual([]);
  expect(recovery.workspace.profile).toBeUndefined();
  expect(JSON.stringify(recovery)).not.toContain("synthetic-refresh");
  await page.screenshot({ path: info.outputPath("recuperacion-cuenta.png") });
  await page
    .locator("#capo-recovery-file")
    .setInputFiles({
      name: "recuperacion.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(recovery)),
    });
  page.once("dialog", (d) => d.accept());
  const previousCopy = page.waitForEvent("download");
  await Promise.all([
    page.waitForEvent("load"),
    page
      .getByRole("button", { name: "Validar y restaurar", exact: true })
      .click(),
  ]);
  expect((await previousCopy).suggestedFilename()).toBe(
    "CAPO-recuperacion-cuenta.json",
  );
  await expect(
    page.getByRole("heading", { name: "Cada control cuenta." }),
  ).toBeVisible();
  await page.locator("#capo-cloud summary").click();
  await page
    .getByRole("button", { name: "Cerrar sesión", exact: true })
    .click();
  await expect(page.locator("#capo-login")).toBeVisible();
});
test("Dirección tiene navegación de lectura y no puede abrir configuración mediante el hash", async ({
  page,
  context,
}) => {
  await mock(context, "direction");
  await page.goto("/");
  await login(page);
  await expect(
    page.getByRole("button", { name: "Iniciar control", exact: true }),
  ).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Configuración", exact: true }),
  ).toBeHidden();
  await page.evaluate(() => (location.hash = "settings"));
  await expect(
    page.getByRole("heading", { name: "Cada control cuenta." }),
  ).toBeVisible();
  await expect(page.locator("#capo-users")).toHaveCount(0);
});
