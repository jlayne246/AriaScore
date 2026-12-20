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
    ("beta", "production", "beta"),
    ("production-apk", "production", "production"),
    ("ios-simulator", "preview", "preview"),
    ("development", "development", None),
    ("diagnostic", "diagnostic", None),
]:
    if name == "diagnostic" and name not in profiles:
        continue
    profile = profiles[name]
    if name == "beta":
        require(profile.get("extends") == "production", "beta must inherit the store build")
        profile = {**profiles["production"], **profile, "env": {**profiles["production"].get("env", {}), **profile.get("env", {})}}
    config = resolve_config(profile)
    configs[name] = config
    require(config["extra"]["appVariant"] == variant, f"{name}: wrong app variant")
    require(config["updates"]["enabled"] is (channel is not None), f"{name}: wrong update state")
    require(profile.get("channel") == channel, f"{name}: wrong EAS channel")
    if channel:
        require(profile.get("environment") == ("production" if name == "beta" else channel), f"{name}: wrong EAS environment")

require(configs["beta"]["android"]["package"] == "com.jlayne246.ariascore", "beta must use Play Store package")
require(profiles["beta"]["android"]["gradleCommand"] == ":app:bundleProductionRelease", "beta must build production AAB")
require(profiles["beta"]["android"]["buildType"] == "app-bundle", "beta artifact must be an AAB")
require(profiles["production"]["distribution"] == "store", "beta must inherit store distribution")
require(profiles["production"]["autoIncrement"] is True, "beta must inherit remote version increment")
require(json.loads((ROOT / "eas.json").read_text())["submit"]["internal-beta"]["android"] == {"track": "internal", "releaseStatus": "draft"}, "internal-beta submission must remain a draft")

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

print(f"OTA configuration passed: {runtime} ({project_id})")
