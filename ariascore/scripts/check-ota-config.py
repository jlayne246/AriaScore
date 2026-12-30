"""Validate the committed OTA configuration without changing native projects."""
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import subprocess
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
ANDROID = ROOT / "android/app"
NS = "{http://schemas.android.com/apk/res/android}"


def require(condition, message):
    if not condition:
        raise SystemExit(f"OTA configuration error: {message}")


def resolve_config(profile):
    env = {**os.environ, **profile.get("env", {})}
    npx = shutil.which("npx.cmd" if os.name == "nt" else "npx")
    require(npx, "npx not found")
    result = subprocess.run(
        [npx, "--no-install", "expo", "config", "--type", "public", "--json"],
        cwd=ROOT, env=env, check=True, capture_output=True, text=True,
    )
    return json.loads(result.stdout)


profiles = json.loads((ROOT / "eas.json").read_text())["build"]
configs = {}
for name, variant, channel in [
    ("preview", "preview", "preview"),
    ("production", "production", "production"),
    ("production-apk", "production", "production"),
    ("ios-simulator", "preview", "preview"),
    ("development", "development", None),
    ("diagnostic", "diagnostic", None),
]:
    if name == "diagnostic" and name not in profiles:
        continue
    profile = profiles[name]
    config = resolve_config(profile)
    configs[name] = config
    require(config["extra"]["appVariant"] == variant, f"{name}: wrong app variant")
    require(config["updates"]["enabled"] is (channel is not None), f"{name}: wrong update state")
    require(profile.get("channel") == channel, f"{name}: wrong EAS channel")
    if channel:
        require(profile.get("environment") == channel, f"{name}: wrong EAS environment")

preview = configs["preview"]
runtime = preview["runtimeVersion"]
project_id = preview["extra"]["eas"]["projectId"]
url = f"https://u.expo.dev/{project_id}"
require(isinstance(runtime, str) and bool(runtime.strip()), "runtime must be a nonempty explicit string")
for name, config in configs.items():
    require(config["runtimeVersion"] == runtime, f"{name}: runtime differs")
    require(config["updates"]["url"] == url, f"{name}: wrong update URL")

manifest = ET.parse(ANDROID / "src/main/AndroidManifest.xml").getroot()
metadata = {
    entry.get(NS + "name"): entry.get(NS + "value")
    for entry in manifest.findall("./application/meta-data")
}
prefix = "expo.modules.updates."
require(metadata.get(prefix + "ENABLED") == "${otaUpdatesEnabled}",
        "Android OTA flag must remain a Gradle placeholder")
require(metadata.get(prefix + "EXPO_UPDATE_URL") == url, "Android update URL differs")
require(metadata.get(prefix + "EXPO_RUNTIME_VERSION") == "@string/expo_runtime_version",
        "Android runtime resource reference differs")
resources = ET.parse(ANDROID / "src/main/res/values/strings.xml").getroot()
resource = resources.find("./string[@name='expo_runtime_version']")
require(resource is not None and resource.text == runtime, "Android runtime differs")
require(resource.get("translatable") == "false", "Android runtime must not be translated")

gradle = (ANDROID / "build.gradle").read_text()
for block, enabled in [("defaultConfig", "false"), ("preview", "true"), ("production", "true")]:
    match = re.search(r"\b" + block + r"\s*\{([^{}]*)", gradle)
    require(match and re.search(
        r'manifestPlaceholders\["otaUpdatesEnabled"\]\s*=\s*"' + enabled + '"', match[1]
    ), f"Android {block}: incorrect OTA flag")

plist_path = ROOT / "ios/AriaScorePreview/Supporting/Expo.plist"
with plist_path.open("rb") as file:
    plist = plistlib.load(file)
require(plist.get("EXUpdatesEnabled") is True, "iOS preview OTA is disabled")
require(plist.get("EXUpdatesURL") == url, "iOS update URL differs")
require(plist.get("EXUpdatesRuntimeVersion") == runtime, "iOS runtime differs")

# Verify Google OAuth is restricted to the iOS preview variant.
def schemes(info):
    return {scheme for entry in info.get("CFBundleURLTypes", [])
            for scheme in entry.get("CFBundleURLSchemes", [])}

client_id = preview["ios"]["infoPlist"].get("GIDClientID")
require(isinstance(client_id, str) and client_id.endswith(".apps.googleusercontent.com"),
        "iOS preview Google client ID missing")
callback = ".".join(reversed(client_id.split(".")))
for name, config in configs.items():
    info = config["ios"].get("infoPlist", {})
    if config["extra"]["appVariant"] == "preview":
        require(info.get("GIDClientID") == client_id and callback in schemes(info),
                f"{name}: Google OAuth config differs")
    else:
        require("GIDClientID" not in info and callback not in schemes(info),
                f"{name}: preview Google OAuth leaked into another variant")
with (ROOT / "ios/AriaScorePreview/Info.plist").open("rb") as file:
    native_info = plistlib.load(file)
require(native_info.get("GIDClientID") == client_id and callback in schemes(native_info),
        "native iOS preview Google OAuth config differs")
require({"ariascore", "com.jlayne246.ariascore.preview", "exp+ariascore"} <= schemes(native_info),
        "existing iOS URL schemes must remain registered")
print("iOS preview OAuth configuration passed")

print(f"OTA configuration passed: {runtime} ({project_id})")
