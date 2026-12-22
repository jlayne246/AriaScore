import { useEffect, useRef, useState } from "react";
import { AppState, Linking } from "react-native";
import * as Updates from "expo-updates";
import { startupUpdateDecision } from "./startupDecision";

// ON_LOAD already checks and downloads in native code. Briefly wait for it
// before mounting the library or reader; never block indefinitely offline.
const STARTUP_BUDGET_MS = 6000;
const BRIDGE_GRACE_MS = 500;

export function useStartupUpdateGate(hasShareIntent: boolean) {
  const enabled = Updates.isEnabled && !__DEV__ && !Updates.isEmergencyLaunch;
  const updates = Updates.useUpdates();
  const [ready, setReady] = useState(!enabled);
  const [graceElapsed, setGraceElapsed] = useState(false);
  const [deadlineElapsed, setDeadlineElapsed] = useState(false);
  const [linkChecked, setLinkChecked] = useState(false);
  const [externalLink, setExternalLink] = useState(false);
  const [active, setActive] = useState(AppState.currentState === "active");
  const restarting = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void Linking.getInitialURL().then(url => {
      if (alive) { setExternalLink(!!url); setLinkChecked(true); }
    }).catch(() => {
      // If the launch intent cannot be checked, prefer opening the app.
      if (alive) { setExternalLink(true); setLinkChecked(true); }
    });
    const grace = setTimeout(() => setGraceElapsed(true), BRIDGE_GRACE_MS);
    const deadline = setTimeout(() => setDeadlineElapsed(true), STARTUP_BUDGET_MS);
    const subscription = AppState.addEventListener("change", state => setActive(state === "active"));
    return () => { alive = false; clearTimeout(grace); clearTimeout(deadline); subscription.remove(); };
  }, [enabled]);

  useEffect(() => {
    if (ready || restarting.current) return;
    const decision = startupUpdateDecision({
      enabled, externalLaunch: hasShareIntent || externalLink, linkChecked, active,
      pending: updates.isUpdatePending,
      checking: updates.isStartupProcedureRunning || updates.isChecking || updates.isDownloading,
      graceElapsed, deadlineElapsed,
    });
    if (decision === "open") setReady(true);
    if (decision === "reload") {
      restarting.current = true;
      void Updates.reloadAsync().catch(error => {
        console.warn("Startup update restart failed", error);
        setReady(true);
      });
    }
  }, [ready, enabled, hasShareIntent, externalLink, linkChecked, active, updates.isUpdatePending,
    updates.isStartupProcedureRunning, updates.isChecking, updates.isDownloading, graceElapsed, deadlineElapsed]);

  return {
    ready,
    message: updates.isUpdatePending ? "Applying update…" : updates.isDownloading ? "Downloading update…" : "Checking for updates…",
  };
}
