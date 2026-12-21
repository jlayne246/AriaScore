# Android themed launcher icon

The normal blue cloud-and-note icon is unchanged. `adaptive-monochrome.png` is a transparent white mask of the same cloud and note, with a transparent gap separating them to preserve both silhouettes at small sizes.

Expo prebuild uses the 1024 × 1024 asset via `android.adaptiveIcon.monochromeImage`. The checked-in Android project also references a 432 × 432 copy in `android/app/src/main/res/drawable-nodpi/ariascore_themed_icon.png` from both adaptive icon XML resources. Update both copies if the mask changes.

Android 13+ launchers that support themed icons tint the mask using the system colour palette. Unsupported launchers and users with themed icons disabled retain the existing icon. Native installation is required; this cannot be delivered through an OTA update.
