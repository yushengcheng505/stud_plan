import { useEffect, useEffectEvent, useState } from "react";
import { apiErrorKey } from "./api-error";
import { SessionExpiredError } from "./auth-api";
import type { MessageKey } from "./messages";

function handleError(error: unknown, expire: () => void, setError: (key: MessageKey) => void) {
  if (error instanceof SessionExpiredError) expire();
  else setError(apiErrorKey(error));
}

export function useLearningData<T>(load: (signal: AbortSignal) => Promise<T>, expire: () => void) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<MessageKey>();
  const [attempt, setAttempt] = useState(0);
  const fetchData = useEffectEvent(load);
  const fail = useEffectEvent((failure: unknown) => handleError(failure, expire, setError));

  useEffect(() => {
    const controller = new AbortController();
    fetchData(controller.signal).then(
      (result) => { if (!controller.signal.aborted) setData(result); },
      (failure) => { if (!controller.signal.aborted) fail(failure); },
    );
    return () => controller.abort();
  }, [attempt]);

  return { data, setData, error, retry: () => { setError(undefined); setAttempt((n) => n + 1); } };
}

export function useLearningWrite(expire: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey>();
  async function write(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try { await action(); }
    catch (failure) { handleError(failure, expire, setError); }
    finally { setBusy(false); }
  }
  return { busy, error, setError, write };
}
