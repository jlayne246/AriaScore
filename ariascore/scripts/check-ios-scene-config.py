"""Check the checked-in SDK 58 iOS scene setup before a simulator build."""
from pathlib import Path
import plistlib
import re

ios = Path(__file__).resolve().parents[1] / "ios"
target = ios / "AriaScorePreview"
with (target / "Info.plist").open("rb") as f:
    info = plistlib.load(f)
manifest = info["UIApplicationSceneManifest"]
assert manifest["UIApplicationSupportsMultipleScenes"] is False
configs = manifest["UISceneConfigurations"]["UIWindowSceneSessionRoleApplication"]
assert len(configs) == 1
assert configs[0]["UISceneDelegateClassName"] == "$(PRODUCT_MODULE_NAME).SceneDelegate"
app = (target / "AppDelegate.swift").read_text()
scene = (target / "SceneDelegate.swift").read_text()
assert app.startswith("internal import Expo\n")
assert scene.startswith("internal import Expo\n")
assert "ExpoReactNativeFactoryProvider" in app
assert "class SceneDelegate: ExpoAppSceneDelegate" in scene
assert "factory.startReactNative(" not in app and "UIWindow(frame:" not in app
assert "reactNativeFactory = factory" in app
project = (ios / "AriaScorePreview.xcodeproj" / "project.pbxproj").read_text()
ref = re.search(r"([A-F0-9]{24}) /\* SceneDelegate.swift \*/ = \{isa = PBXFileReference;", project)
assert ref, "SceneDelegate missing from file references"
build = re.search(r"([A-F0-9]{24}) /\* SceneDelegate.swift in Sources \*/ = \{isa = PBXBuildFile; fileRef = " + ref[1], project)
assert build, "SceneDelegate missing build file"
assert re.search(r"(?m)^\s+" + build[1] + r" /\* SceneDelegate.swift in Sources \*/,", project)
print("iOS scene manifest, app delegate and Xcode source membership passed")
