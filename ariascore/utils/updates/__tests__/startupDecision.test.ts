import { startupUpdateDecision } from "../startupDecision";

describe("startup OTA decision", () => {
  const state = { enabled: true, externalLaunch: false, linkChecked: true, active: true,
    pending: false, checking: true, graceElapsed: true, deadlineElapsed: false };
  it("waits briefly for the native startup download", () => {
    expect(startupUpdateDecision(state)).toBe("wait");
  });
  it("restarts before mounting interactive screens when the update is downloaded", () => {
    expect(startupUpdateDecision({...state, pending: true})).toBe("reload");
  });
  it("opens if there is no update", () => {
    expect(startupUpdateDecision({...state, checking: false})).toBe("open");
  });
  it("opens offline or if the startup budget expires; never reloads a late update", () => {
    expect(startupUpdateDecision({...state, deadlineElapsed: true, pending: true})).toBe("open");
  });
  it("preserves shared scores, deep links and disabled update builds", () => {
    expect(startupUpdateDecision({...state, externalLaunch: true, pending: true})).toBe("open");
    expect(startupUpdateDecision({...state, enabled: false})).toBe("open");
    expect(startupUpdateDecision({...state, linkChecked: false, pending: true})).toBe("wait");
  });
});
