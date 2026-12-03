#!/usr/bin/env python3
"""Build the Android notification bridge with an SDK JAR and D8."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
PLUGIN = HERE.parent
ENTRY_POINT = "dev.fluttershy2008.messagelogger.PushPreviews"
ABI = {
    "kotlin/Unit.java": "package kotlin; public final class Unit { public static final Unit INSTANCE = new Unit(); }",
    "kotlin/jvm/functions/Function1.java": "package kotlin.jvm.functions; public interface Function1<P,R> { R invoke(P p); }",
    "app/valenced/plugins/PluginBuilder.java": """
        package app.valenced.plugins;
        import kotlin.Unit; import kotlin.jvm.functions.Function1;
        public class PluginBuilder {
            public void start(Function1<PluginScope, Unit> block) {}
            public void stop(Function1<PluginScope, Unit> block) {}
        }""",
    "app/valenced/plugins/PluginScope.java": """
        package app.valenced.plugins;
        public interface PluginScope extends app.valenced.xposed.api.HostScope {
            java.io.File getStorageDir();
        }""",
    "app/valenced/xposed/api/HostScope.java": """
        package app.valenced.xposed.api;
        public interface HostScope {
            ClassLoader getClassLoader();
            app.valenced.bridge.ValencedBridge getBridge();
            void withAppContext(kotlin.jvm.functions.Function1<android.content.Context, kotlin.Unit> block);
        }""",
    "app/valenced/bridge/ValencedBridge.java": """
        package app.valenced.bridge;
        public interface ValencedBridge {
            void registerMethod(String name, kotlin.jvm.functions.Function1<java.util.List<?>, Object> handler);
        }""",
    "de/robv/android/xposed/XC_MethodHook.java": """
        package de.robv.android.xposed;
        public class XC_MethodHook {
            protected void beforeHookedMethod(MethodHookParam param) throws Throwable {}
            public static class MethodHookParam { public Object[] args; public Object thisObject; }
            public class Unhook { public void unhook() {} }
        }""",
    "de/robv/android/xposed/XposedBridge.java": """
        package de.robv.android.xposed;
        public final class XposedBridge {
            public static XC_MethodHook.Unhook hookMethod(java.lang.reflect.Member method, XC_MethodHook callback) { return null; }
        }""",
}


def run(*args):
    subprocess.run([str(arg) for arg in args], check=True)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def build():
    sdk = Path(os.environ["ANDROID_JAR"]).resolve()
    d8 = Path(os.environ["D8_JAR"]).resolve()
    compiler = [shutil.which("javac")] if shutil.which("javac") else ["java", "com.sun.tools.javac.Main"]
    compiler += ["-source", "8", "-target", "8", "-Xlint:-options", "-g:none"]
    with tempfile.TemporaryDirectory(prefix="message-logger-native-") as directory:
        temp = Path(directory)
        declarations = temp / "declarations"
        abi, classes = temp / "abi", temp / "classes"
        for name, source in ABI.items():
            file = declarations / name
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_text(source)
        run(*compiler, "-cp", sdk, "-d", abi, *sorted(declarations.rglob("*.java")))
        source = HERE / "PushPreviews.java"
        run(*compiler, "-cp", os.pathsep.join(map(str, (sdk, abi))), "-d", classes, source)
        if os.environ.get("JSON_JAR"):
            json_jar = Path(os.environ["JSON_JAR"]).resolve()
            classpath = os.pathsep.join(map(str, (json_jar, sdk, abi, classes)))
            tests = temp / "tests"
            run(*compiler, "-cp", classpath, "-d", tests, HERE / "tests" / "PushPreviewTest.java")
            run("java", "-cp", classpath + os.pathsep + str(tests), "PushPreviewTest")
        dex_jar = temp / "dex.jar"
        run("java", "-cp", d8, "com.android.tools.r8.D8", "--min-api", "24", "--lib", sdk,
            "--classpath", abi, "--output", dex_jar, *sorted(classes.rglob("*.class")))
        with zipfile.ZipFile(dex_jar) as compiled:
            dex = compiled.read("classes.dex")
        entry = zipfile.ZipInfo("classes.dex", (2026, 12, 3, 0, 0, 0))
        entry.external_attr = 0o100644 << 16
        path = PLUGIN / "plugin.jar"
        with zipfile.ZipFile(path, "w") as archive:
            archive.writestr(entry, dex, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
        metadata = {"entryPoint": ENTRY_POINT, "minAndroidApi": 24, "sources": {
            "native/PushPreviews.java": digest(source),
        }, "sha256": digest(path)}
        (PLUGIN / "native-source.json").write_text(json.dumps(metadata, indent=2) + "\n")


if __name__ == "__main__":
    build()
