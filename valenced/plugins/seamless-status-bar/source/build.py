#!/usr/bin/env python3
"""Build the Android payload with the Android SDK and dx. No network access needed."""
from pathlib import Path
import hashlib, json, os, shutil, subprocess, tempfile, zipfile

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'source'
SOURCE = sorted((BASE / 'native').glob('*.java'))
# Compile-only declarations for Valenced 1.4.0. Only the two native sources
# and their anonymous classes go into classes.dex.
API = {
    'kotlin/Unit.java': 'package kotlin; public final class Unit { public static final Unit INSTANCE = new Unit(); }',
    'kotlin/jvm/functions/Function1.java': 'package kotlin.jvm.functions; public interface Function1<P,R> { R invoke(P arg); }',
    'app/valenced/plugins/PluginBuilder.java': '''package app.valenced.plugins; import kotlin.Unit; import kotlin.jvm.functions.Function1;
        public class PluginBuilder {
          public Function1<PluginScope,Unit> begin,end;
          public void start(Function1<PluginScope,Unit> fn) { begin = fn; }
          public void stop(Function1<PluginScope,Unit> fn) { end = fn; }
        }''',
    'app/valenced/plugins/PluginScope.java': 'package app.valenced.plugins; public interface PluginScope extends app.valenced.xposed.api.HostScope {}',
    'app/valenced/xposed/api/HostScope.java': '''package app.valenced.xposed.api; import kotlin.Unit; import kotlin.jvm.functions.Function1;
        public interface HostScope {
            app.valenced.bridge.ValencedBridge getBridge();
            void withAppActivity(Function1<android.app.Activity,Unit> fn);
        }''',
    'app/valenced/bridge/ValencedBridge.java': '''package app.valenced.bridge; import java.util.List; import kotlin.jvm.functions.Function1;
        public interface ValencedBridge { void registerMethod(String name, Function1<List<?>,Object> fn); }''',
}
def compile_java(dest, files, cp=None):
    dest.mkdir()
    compiler = ['javac'] if shutil.which('javac') else ['java', 'com.sun.tools.javac.Main']
    command = compiler + ['-source', '8', '-target', '8', '-Xlint:-options', '-g:none', '-d', str(dest)]
    if cp:
        command += ['-cp', str(cp)]
    subprocess.run(command + [str(p) for p in files], check=True)

def declarations(work, entries):
    files = []
    for key, value in entries.items():
        path = work / 'stubs' / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(value)
        files.append(path)
    return files

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def metadata():
    return dict(entryPoint='dev.fluttershy2008.statusbar.SeamlessBar', minAndroidApi=23,
                sources={p.relative_to(ROOT).as_posix(): digest(p) for p in SOURCE},
                sha256=digest(ROOT / 'plugin.jar'))

def build():
    sdk, dx = Path(os.environ['ANDROID_JAR']), Path(os.environ['DX_JAR'])
    with tempfile.TemporaryDirectory() as temp:
        work = Path(temp)
        abi, classes = work / 'abi', work / 'classes'
        compile_java(abi, declarations(work, API), sdk)
        compile_java(classes, SOURCE, str(sdk) + os.pathsep + str(abi))
        raw = work / 'classes.dex'
        subprocess.run(['java', '-cp', str(dx), 'com.android.dx.command.Main', '--dex',
                        '--min-sdk-version=23', '--output=' + str(raw), str(classes)], check=True)
        dex = raw.read_bytes()
        assert dex.startswith(b'dex\n035\0') and b'Ldev/fluttershy2008/statusbar/SeamlessBar;' in dex
        with zipfile.ZipFile(ROOT / 'plugin.jar', 'w') as jar:
            entry = zipfile.ZipInfo('classes.dex', (2026, 12, 21, 0, 0, 0))
            entry.external_attr = 0o100644 << 16
            jar.writestr(entry, dex, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
        (ROOT / 'native-source.json').write_text(json.dumps(metadata(), indent=2) + '\n')

if __name__ == '__main__':
    build()
