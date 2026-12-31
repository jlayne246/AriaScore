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
    ("diagnostic", "diagnostic", "diagnostic-email"),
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
        expected_environment = "preview" if name == "diagnostic" else channel
        require(profile.get("environment") == expected_environment, f"{name}: wrong EAS environment")

preview = configs["preview"]
runtime = preview["runtimeVersion"]
project_id = preview["extra"]["eas"]["projectId"]
url = f"https://u.expo.dev/{project_id}"
require(isinstance(runtime, str) and bool(runtime.strip()), "runtime must be a nonempty explicit string")
diagnostic_runtime = "2.0.0-diagnostic-email.1"
for name, config in configs.items():
    expected_runtime = diagnostic_runtime if name == "diagnostic" else runtime
    require(config["runtimeVersion"] == expected_runtime, f"{name}: runtime differs")
    if name == "diagnostic":
        require(diagnostic_runtime != runtime, "diagnostic runtime must be isolated")
        require(config["updates"].get("requestHeaders") == {"expo-channel-name": "diagnostic-email"},
                "diagnostic: incorrect OTA request headers")
        require(config["android"]["package"] == "com.jlayne246.ariascore.diagnostic",
                "diagnostic: incorrect Android package")
    else:
        require(config["updates"].get("requestHeaders", {}).get("expo-channel-name") != "diagnostic-email",
                f"{name}: unexpectedly uses the diagnostic channel")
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
flags = [("defaultConfig", "false"), ("preview", "true"), ("production", "true")]
if "diagnostic" in configs:
    flags.append(("diagnostic", "true"))
for block, enabled in flags:
    match = re.search(r"\b" + block + r"\s*\{([^{}]*)", gradle)
    require(match and re.search(
        r'manifestPlaceholders\["otaUpdatesEnabled"\]\s*=\s*"' + enabled + '"', match[1]
    ), f"Android {block}: incorrect OTA flag")

if "diagnostic" in configs:
    overlay = ANDROID / "src/diagnostic"
    diagnostic_resources = ET.parse(overlay / "res/values/strings.xml").getroot()
    diagnostic_resource = diagnostic_resources.find("./string[@name='expo_runtime_version']")
    require(diagnostic_resource is not None and diagnostic_resource.text == diagnostic_runtime,
            "Android diagnostic runtime differs")
    require(diagnostic_resource.get("translatable") == "false",
            "Android diagnostic runtime must not be translated")
    diagnostic_manifest = ET.parse(overlay / "AndroidManifest.xml").getroot()
    diagnostic_headers = {
        entry.get(NS + "name"): entry.get(NS + "value")
        for entry in diagnostic_manifest.findall("./application/meta-data")
    }
    require(json.loads(diagnostic_headers.get(prefix + "UPDATES_CONFIGURATION_REQUEST_HEADERS_KEY", "{}"))
            == {"expo-channel-name": "diagnostic-email"},
            "Android diagnostic channel header differs")
    require(re.search(r"\bdiagnostic\s*\{[^{}]*applicationId\s+['\"]com\.jlayne246\.ariascore\.diagnostic['\"]", gradle),
            "Android diagnostic package differs")

plist_path = ROOT / "ios/AriaScorePreview/Supporting/Expo.plist"
with plist_path.open("rb") as file:
    plist = plistlib.load(file)
require(plist.get("EXUpdatesEnabled") is True, "iOS preview OTA is disabled")
require(plist.get("EXUpdatesURL") == url, "iOS update URL differs")
require(plist.get("EXUpdatesRuntimeVersion") == runtime, "iOS runtime differs")

print(f"OTA configuration passed: {runtime} ({project_id})")
