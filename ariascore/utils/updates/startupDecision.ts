export type StartupUpdateDecision = "wait" | "open" | "reload";

/** Only restart before the application is interactive, never at the expense of an external import. */
export function startupUpdateDecision(state: {
  enabled: boolean;
  externalLaunch: boolean;
  linkChecked: boolean;
  active: boolean;
  pending: boolean;
  checking: boolean;
  graceElapsed: boolean;
  deadlineElapsed: boolean;
}): StartupUpdateDecision {
  if (!state.enabled || state.externalLaunch || state.deadlineElapsed) return "open";
  if (!state.linkChecked || !state.active || !state.graceElapsed) return "wait";
  if (state.pending) return "reload";
  if (state.checking) return "wait";
  return "open";
}
