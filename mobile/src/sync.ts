import { Session } from "./api";
import { actions, persist, store } from "./store";
const { dispatch, getState } = store;
export function report(error: unknown) {
  const message = error instanceof Error ? error.message : "Request failed";
  console.warn(
    JSON.stringify({
      event: "register.error",
      pending: getState().queue.length,
      time: new Date().toISOString(),
    }),
  );
  dispatch(actions.error(message));
}
export async function sync(api: Session, operation?: () => Promise<unknown>) {
  if (getState().busy || getState().offline) return;
  dispatch(actions.busy(true));
  dispatch(actions.error(""));
  try {
    await persist(api.email);
    await operation?.();
    dispatch(actions.rejected(""));
    const completed: string[] = [];
    for (const ticket of getState().queue) {
      try {
        await api.sell(ticket);
        completed.push(ticket.key);
      } catch (e) {
        // Never permit cancellation on a timeout: the server may have committed.
        const errors = (
          e as { graphQLErrors?: { extensions?: { code?: string } }[] }
        )?.graphQLErrors;
        if (errors?.some((err) => err.extensions?.code === "STOCK_CONFLICT"))
          dispatch(actions.rejected(ticket.key));
        report(e);
        break;
      }
    }
    const snapshot = await api.load();
    const lastSync = new Date().toISOString();
    dispatch(actions.synced({ ...snapshot, completed, lastSync }));
    await persist(api.email);
    console.info(
      JSON.stringify({
        event: "register.sync",
        completed: completed.length,
        time: lastSync,
      }),
    );
  } catch (e) {
    report(e);
  } finally {
    dispatch(actions.busy(false));
  }
}
