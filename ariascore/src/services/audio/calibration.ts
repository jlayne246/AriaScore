// OTA-tunable calibration. Native code validates every parameter and
// retains conservative output limits. Older runtimes ignore this profile.
export const audioCalibration = {
  "voiceGain": 0.12,
  "bassBoost": 1.6,
  "bassHarmonics": 0.85,
  "bassCorner": 240,
  "attack": 0.003,
  "strikeDuration": 1.1,
  "strikeDecay": 2.8,
  "releaseDuration": 3.2,
  "releaseDecay": 3.5,
  "polyphony": 8,
  "gateLow": 0.000005,
  "gateNormal": 1.6e-7,
  "gateHigh": 2.5e-8,
  "yinLow": 0.15,
  "yinNormal": 0.22,
  "yinHigh": 0.28,
  "minHz": 16,
  "maxHz": 8000,
  "candidateMargin": 0.035,
  "confidenceMultiplier": 1.5
} satisfies Record<string,number>;
