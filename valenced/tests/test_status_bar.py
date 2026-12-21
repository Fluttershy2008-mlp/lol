"""Exercise the shipped native code with controllable Android window and lifecycle events."""
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
import zipfile

PLUGIN = Path(__file__).resolve().parents[1] / "plugins/seamless-status-bar"
spec = importlib.util.spec_from_file_location('status_build', PLUGIN / 'source/build.py')
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)

ANDROID = {
    'android/R.java': 'package android; public final class R {public static class id {public static final int content=1;}}',
    'android/os/Bundle.java': 'package android.os; public class Bundle {}',
    'android/os/Build.java': 'package android.os; public class Build { public static class VERSION { public static int SDK_INT=37; }}',
    'android/os/Looper.java': 'package android.os; public class Looper {public static Looper getMainLooper(){return new Looper();}}',
    'android/os/Handler.java': '''package android.os; public class Handler {
        public Handler(Looper l){} public boolean post(Runnable r){r.run();return true;}
    }''',
    'android/graphics/Color.java': '''package android.graphics; public class Color {
        public static final int TRANSPARENT=0;
        public static int alpha(int c){return c>>>24;} public static int red(int c){return (c>>>16)&255;}
        public static int green(int c){return (c>>>8)&255;} public static int blue(int c){return c&255;}
    }''',
    'android/graphics/drawable/Drawable.java': '''package android.graphics.drawable; public class Drawable {
        public int width,height; public void setBounds(int l,int t,int r,int b){assert l==0 && t==0; width=r-l;height=b-t;}
    }''',
    'android/graphics/drawable/ColorDrawable.java': '''package android.graphics.drawable; public class ColorDrawable extends Drawable {
        int colour; public ColorDrawable(int c){colour=c;} public int getColor(){return colour;} public void setColor(int c){colour=c;}
    }''',
    'android/view/WindowInsets.java': '''package android.view; public class WindowInsets {
        public static class Type { public static int statusBars(){return 1;} public static int captionBar(){return 2;} }
        public int top=74; public boolean visible=true, caption;
        public boolean isVisible(int type){return type==1 ? visible : caption;}
        public WindowInsets getInsets(int type){assert type==1;return this;}
        public int getSystemWindowInsetTop(){return top;}
    }''',
    'android/view/WindowInsetsController.java': '''package android.view; public class WindowInsetsController {
        public static final int APPEARANCE_LIGHT_STATUS_BARS=8;
        public int flags=16;
        public int getSystemBarsAppearance(){return flags;}
        public void setSystemBarsAppearance(int value,int mask){assert mask==8;flags=(flags & ~mask)|(value & mask);}
    }''',
    'android/view/WindowManager.java': '''package android.view; public class WindowManager {
        public static class LayoutParams {public int flags; public static final int FLAG_TRANSLUCENT_STATUS=67108864, FLAG_FULLSCREEN=1024;}
    }''',
    'android/view/ViewTreeObserver.java': '''package android.view; public class ViewTreeObserver {
        public interface OnGlobalLayoutListener {void onGlobalLayout();}
        public interface OnWindowFocusChangeListener {void onWindowFocusChanged(boolean value);}
        public OnGlobalLayoutListener layout; public OnWindowFocusChangeListener focus;
        public boolean isAlive(){return true;}
        public void addOnGlobalLayoutListener(OnGlobalLayoutListener l){assert layout==null;layout=l;}
        public void removeOnGlobalLayoutListener(OnGlobalLayoutListener l){assert l==layout;layout=null;}
        public void addOnWindowFocusChangeListener(OnWindowFocusChangeListener f){assert focus==null;focus=f;}
        public void removeOnWindowFocusChangeListener(OnWindowFocusChangeListener f){assert f==focus;focus=null;}
    }''',
    'android/view/View.java': '''package android.view; import android.graphics.drawable.Drawable; public class View {
        public static final int SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN=1024, SYSTEM_UI_FLAG_LIGHT_STATUS_BAR=8192,
            SYSTEM_UI_FLAG_FULLSCREEN=4, VISIBLE=0;
        public static class Overlay {
            public Drawable drawable;
            public void add(Drawable d){assert drawable==null;drawable=d;}
            public void remove(Drawable d){assert drawable==d;drawable=null;}
        }
        public int y,w=709,h=1536,flags,padding;
        public Drawable bg;
        public WindowInsets insets=new WindowInsets();
        public ViewTreeObserver obs=new ViewTreeObserver();
        public Overlay overlay=new Overlay();
        public Runnable task;
        public void postOnAnimation(Runnable r){assert task==null;task=r;}
        public boolean removeCallbacks(Runnable r){if(task==r)task=null;return true;}
        public void flush(){Runnable old=task;task=null;if(old!=null)old.run();}
        public void layout(){obs.layout.onGlobalLayout();flush();}
        public ViewTreeObserver getViewTreeObserver(){return obs;}
        public Overlay getOverlay(){return overlay;}
        public boolean isAttachedToWindow(){return true;}
        public int getWidth(){return w;} public int getHeight(){return h;}
        public void getLocationInWindow(int[] a){a[0]=0;a[1]=y;}
        public int getSystemUiVisibility(){return flags;} public void setSystemUiVisibility(int f){flags=f;}
        public int getPaddingTop(){return padding;} public Drawable getBackground(){return bg;}
        public float getAlpha(){return 1f;} public int getVisibility(){return VISIBLE;}
        public WindowInsets getRootWindowInsets(){return insets;} public void requestApplyInsets(){}
    }''',
    'android/view/ViewGroup.java': '''package android.view; import java.util.ArrayList; public class ViewGroup extends View {
        public ArrayList<View> children=new ArrayList<>();
        public int getChildCount(){return children.size();} public View getChildAt(int n){return children.get(n);}
    }''',
    'android/view/Window.java': '''package android.view; public class Window {
        public View decor=new View(); public ViewGroup content=new ViewGroup(); public int colour=0xff232428;
        public boolean contrast=true;
        private WindowManager.LayoutParams attrs=new WindowManager.LayoutParams();
        public WindowInsetsController controller=new WindowInsetsController();
        public View getDecorView(){return decor;} public View findViewById(int id){assert id==1;return content;}
        public WindowManager.LayoutParams getAttributes(){return attrs;}
        public void clearFlags(int f){attrs.flags &= ~f;} public void addFlags(int f){attrs.flags |= f;}
        public int getStatusBarColor(){return colour;} public void setStatusBarColor(int c){colour=c;}
        public boolean isStatusBarContrastEnforced(){return contrast;} public void setStatusBarContrastEnforced(boolean c){contrast=c;}
        public WindowInsetsController getInsetsController(){return controller;}
    }''',
    'android/app/Application.java': '''package android.app; import android.os.Bundle; public class Application {
        public interface ActivityLifecycleCallbacks {
            void onActivityCreated(Activity a,Bundle b); void onActivityStarted(Activity a);
            void onActivityResumed(Activity a); void onActivityPaused(Activity a); void onActivityStopped(Activity a);
            void onActivitySaveInstanceState(Activity a,Bundle b); void onActivityDestroyed(Activity a);
        }
        public ActivityLifecycleCallbacks listener;
        public void registerActivityLifecycleCallbacks(ActivityLifecycleCallbacks l){assert listener==null;listener=l;}
        public void unregisterActivityLifecycleCallbacks(ActivityLifecycleCallbacks l){assert listener==l;listener=null;}
    }''',
    'android/app/Activity.java': '''package android.app; import android.view.Window; public class Activity {
        public Window window=new Window(); public Application app=new Application(); public boolean pip;
        public Window getWindow(){return window;} public Application getApplication(){return app;}
        public boolean isDestroyed(){return false;} public boolean isFinishing(){return false;}
        public boolean isInPictureInPictureMode(){return pip;}
    }''',
}


class StatusBarTest(unittest.TestCase):
    def test_payload(self):
        manifest = json.loads((PLUGIN / "manifest.json").read_text())
        meta = json.loads((PLUGIN / "native-source.json").read_text())
        self.assertEqual(builder.metadata(), meta)
        self.assertEqual(meta['entryPoint'], manifest['dist']['android']['class'])
        with zipfile.ZipFile(PLUGIN / manifest['dist']['android']['path']) as jar:
            self.assertEqual(jar.namelist(), ['classes.dex'])
            dex = jar.read('classes.dex')
            self.assertIn(b'Ldev/fluttershy2008/statusbar/WindowBar;', dex)
            self.assertIn((manifest['id'] + '.configure').encode(), dex)
            self.assertNotIn(b'setNavigationBarColor', dex)

    def test_lifecycle(self):
        with tempfile.TemporaryDirectory() as folder:
            work = Path(folder)
            stubs = builder.declarations(work, {**builder.API, **ANDROID})
            classes = work / 'classes'
            builder.compile_java(classes, stubs + builder.SOURCE + [PLUGIN / 'source/tests/BarTest.java'])
            subprocess.run(['java', '-ea', '-cp', str(classes), 'dev.fluttershy2008.statusbar.BarTest'], check=True)

    def test_android_sdk(self):
        sdk = os.environ.get('ANDROID_JAR')
        if not sdk:
            platforms = Path(os.environ.get('ANDROID_HOME', '/nonexistent')) / 'platforms'
            sdk = next((p for p in sorted(platforms.glob('android-*/android.jar'), reverse=True)
                        if p.parent.name[8:].isdigit() and int(p.parent.name[8:]) >= 30), None)
        if not sdk:
            self.skipTest('Set ANDROID_JAR to an Android SDK platform >= 30 to compile against the SDK')
        with tempfile.TemporaryDirectory() as folder:
            work = Path(folder)
            builder.compile_java(work / 'classes', builder.declarations(work, builder.API) + builder.SOURCE, sdk)
