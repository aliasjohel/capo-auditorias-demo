export async function settleAccount({
  flush,
  engine,
  store,
  online = () => navigator.onLine,
}) {
  await flush?.();
  if (!store.locked && online()) await engine.run();
  // Drain any request already in flight before inspecting the final queue.
  await engine.stop();
  const state = await store.transitionStatus();
  if (state.pending || state.conflicts)
    throw Error(
      `Hay ${state.pending} cambio(s) pendiente(s) y ${state.conflicts} conflicto(s). Sincronizá o resolvé los conflictos antes de cerrar sesión o cambiar la contraseña. Los datos se conservan en esta cuenta.`,
    );
  return state;
}
