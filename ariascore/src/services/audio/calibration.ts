// OTA-tunable calibration. Native code validates every parameter and
// retains conservative output limits. Older runtimes ignore this profile.
export const audioCalibration = {
  "voiceGain": 0.1,
  "bassBoost": 1.6,
  "bassHarmonics": 0.65,
  "bassCorner": 180,
  "attack": 0.008,
  "strikeDuration": 0.8,
  "strikeDecay": 4,
  "releaseDuration": 2.2,
  "releaseDecay": 4.5,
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
