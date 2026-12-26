"""Build an unsigned, aligned APK on Windows with JDK 17+ and Android SDK 35."""
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
import zipfile

HERE = Path(__file__).resolve().parent
WEB = HERE.parent / "web"
tools = Path(os.environ.get("ANDROID_SDK_ROOT") or os.environ.get("ANDROID_HOME") or HERE / "tools")
platform = tools / "platforms/android-35/android.jar"
bt = tools / "build-tools" / os.environ.get("BUILD_TOOLS_VERSION", "35.0.0")
jdk = Path(os.environ.get("JAVA_HOME", "")) / "bin"
if not platform.is_file() and (tools / "android-35/android.jar").is_file():
    # Standalone platform and build-tools archives extracted into the same directory.
    platform, bt = tools / "android-35/android.jar", tools / "android-15"
platform, bt, jdk = platform.resolve(), bt.resolve(), jdk.resolve()
for path in (WEB/"index.html", WEB/"icon.png", platform, bt/"aapt2.exe", bt/"zipalign.exe",
             bt/"lib/d8.jar", bt/"core-lambda-stubs.jar", jdk/"javac.exe", jdk/"java.exe"):
    if not path.is_file():
        raise SystemExit(f"Missing {path}. Build the web page and check JAVA_HOME / ANDROID_SDK_ROOT.")
work = HERE / "build"
work.mkdir(exist_ok=True)
out = work / "aligned.apk"
with TemporaryDirectory(dir=work) as tmp:
    def run(*args):
        subprocess.run([str(a) for a in args], cwd=tmp, check=True)
    p = Path(tmp)
    for folder in ("res/drawable-nodpi", "classes", "dex", "assets"):
        (p / folder).mkdir(parents=True)
    shutil.copyfile(WEB/"icon.png", p/"res/drawable-nodpi/icon.png")
    shutil.copyfile(WEB/"index.html", p/"assets/index.html")
    run(bt/"aapt2.exe", "compile", "--dir", "res", "-o", "compiled.zip")
    run(bt/"aapt2.exe", "link", "-o", "base.apk", "--manifest", HERE/"AndroidManifest.xml",
        "-I", platform, "-A", "assets", "compiled.zip")
    run(jdk/"javac.exe", "-encoding", "UTF-8", "-source", "8", "-target", "8",
        "-bootclasspath", str(bt/"core-lambda-stubs.jar")+os.pathsep+str(platform),
        "-d", "classes", HERE/"StudyActivity.java", HERE/"StudyServer.java")
    run(jdk/"java.exe", "-cp", bt/"lib/d8.jar", "com.android.tools.r8.D8", "--release",
        "--lib", platform, "--min-api", "26", "--output", "dex",
        *sorted((p/"classes").rglob("*.class")))
    with zipfile.ZipFile(p/"base.apk","a") as z:
        z.write(p/"dex/classes.dex", "classes.dex", compress_type=zipfile.ZIP_DEFLATED)
    run(bt/"zipalign.exe", "-f", "4", "base.apk", out)
    run(bt/"zipalign.exe", "-c", "4", out)
with zipfile.ZipFile(out) as z:
    if z.testzip() or z.read("assets/index.html") != (WEB/"index.html").read_bytes():
        raise RuntimeError("APK integrity check failed.")
print("Unsigned APK:",out)
