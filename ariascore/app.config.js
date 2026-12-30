import "dotenv/config";

// Public native OAuth client ID; preview bundle only, never a client secret.
const IOS_PREVIEW_GOOGLE_CLIENT_ID = "1050013111376-n3qav5gp7562i7pe6qcllbflanq4mg9i.apps.googleusercontent.com";
const IOS_PREVIEW_GOOGLE_CALLBACK = "com.googleusercontent.apps.1050013111376-n3qav5gp7562i7pe6qcllbflanq4mg9i";

const APP_VARIANTS = {
  development: {
    name: "AriaScore Dev",
    packageName: "com.jlayne246.ariascore.dev",
  },
  preview: {
    name: "AriaScore Preview",
    packageName: "com.jlayne246.ariascore.preview",
  },
  diagnostic: {
    name: "AriaScore Diagnostic",
    packageName: "com.jlayne246.ariascore.diagnostic",
  },
  production: {
    name: "AriaScore",
    packageName: "com.jlayne246.ariascore",
  },
};

function getAppVariant() {
  const variant = process.env.APP_VARIANT;

  if (
    variant === "development" ||
    variant === "preview" ||
    variant === "production" ||
    variant === "diagnostic"
  ) {
    return variant;
  }

  /*
   * Default ordinary local Expo commands to development.
   * Use APP_VARIANT=production explicitly when resolving
   * production config locally.
   */
  return "development";
}

export default ({ config }) => {
  const appVariant = getAppVariant();
  const variantConfig = APP_VARIANTS[appVariant];

  const shareExtensionBundleIdentifier =
  `${variantConfig.packageName}.share-extension`;

  const appVersion =
    process.env.APP_VERSION ?? "1.0.4";

  /*
   * Used only if you are managing Android build numbers
   * locally rather than through EAS remote versioning.
   */
  const androidVersionCode = Number(
    process.env.ANDROID_VERSION_CODE ?? "7"
  );

  /*
   * iOS buildNumber must be a string.
   */
  const iosBuildNumber =
    process.env.IOS_BUILD_NUMBER ?? "1";

  const useDevClient =
    process.env.USE_DEV_CLIENT === "true";

  return {
    ...config,

    name: variantConfig.name,
    slug: "ariascore",
    scheme: "ariascore",

    /*
     * User-facing version:
     * 1.0.4, 1.1.0, 1.2.0, etc.
     */
    version: appVersion,

    orientation: "default",
    icon: "./assets/adaptive-icon.png",
    userInterfaceStyle: "automatic",

    ios: {
      ...config.ios,
      supportsTablet: true,
      bundleIdentifier:
        variantConfig.packageName,

      infoPlist: {
        ...config.ios?.infoPlist,
        ...(appVariant === "preview" ? {
          GIDClientID: IOS_PREVIEW_GOOGLE_CLIENT_ID,
          CFBundleURLTypes: [
            ...(config.ios?.infoPlist?.CFBundleURLTypes ?? []),
            { CFBundleURLSchemes: [IOS_PREVIEW_GOOGLE_CALLBACK] },
          ],
        } : {}),

        NSMicrophoneUsageDescription: "AriaScore uses the microphone to detect musical pitch for the chromatic tuner.",
        NSCameraUsageDescription:
          "AriaScore uses the camera to scan sheet music and detect facial gestures for hands-free page turning.",
      },

      /*
       * Remove this if EAS remotely manages build numbers.
       */
      // buildNumber: iosBuildNumber,

    },

    android: {
      ...config.android,
      permissions: [...new Set([...(config.android?.permissions ?? []), "android.permission.RECORD_AUDIO"])],

      adaptiveIcon: {
        foregroundImage:
          "./assets/adaptive-icon.png",
        backgroundColor: "#0099FF",
      },

      /*
       * Remove this if EAS remotely manages versionCode.
       */
      // versionCode: androidVersionCode,

      package: variantConfig.packageName,
    },

    // Bump this runtime whenever native code or native dependencies change.
    runtimeVersion: "2.0.0-ios-simulator.4",

    updates: {
      ...config.updates,
      enabled: appVariant === "preview" || appVariant === "production",
      url: "https://u.expo.dev/3d7912dd-b338-46d4-9545-b1933e85224a",
      checkAutomatically: "ON_LOAD",
      fallbackToCacheTimeout: 0,
    },

    web: {
      ...config.web,
      favicon: "./assets/favicon.png",
    },

    extra: {
      ...config.extra,

      appVariant,

      eas: {
        ...config.extra?.eas,
        projectId:
          "3d7912dd-b338-46d4-9545-b1933e85224a",
      },
    },

    owner: "jlayne246",

    plugins: [
      ...(config.plugins || []),

      ...(useDevClient
        ? ["expo-dev-client"]
        : []),

      [
        "expo-build-properties",
        {
          android: {
            compileSdkVersion: 37,
            targetSdkVersion: 36,
            buildToolsVersion: "36.0.0",
          },

          ios: {
            deploymentTarget: "16.4",
          },
        },
      ],

      "expo-font",
      [
        "expo-share-intent",
        {
          ios: {
            extensionBundleIdentifier:
              shareExtensionBundleIdentifier,
          },
        },
      ],
      "expo-image",
      "expo-sharing",
      "expo-status-bar",
      "expo-sqlite",
      [
        "expo-splash-screen",
        {
          image: "./assets/splash-icon.png",
          resizeMode: "contain",
          backgroundColor: "#0099FF",
        },
      ],
      [
        "expo-navigation-bar",
        {
          enforceContrast: false,
          style: "auto",
          hidden: false,
        },
      ],
    ],
  };
};
