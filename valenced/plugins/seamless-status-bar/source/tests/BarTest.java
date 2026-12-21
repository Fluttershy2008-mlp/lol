/* SPDX-License-Identifier: MIT */
package dev.fluttershy2008.statusbar;

import android.app.Activity;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import app.valenced.bridge.ValencedBridge;
import app.valenced.plugins.PluginScope;
import java.util.Arrays;
import java.util.List;
import kotlin.Unit;
import kotlin.jvm.functions.Function1;

/** Run against the fake Android window in valenced/tests/test_status_bar.py. */
public final class BarTest implements PluginScope, ValencedBridge {
    final Activity main = new Activity();
    Function1<List<?>, Object> configure;
    Function1<Activity, Unit> attach;

    @Override public ValencedBridge getBridge() { return this; }
    @Override public void registerMethod(String name, Function1<List<?>, Object> callback) {
        assert name.equals("dev.fluttershy2008.seamless-status-bar.configure");
        configure = callback;
    }
    @Override public void withAppActivity(Function1<Activity, Unit> callback) {
        attach = callback;
        callback.invoke(main);
    }

    private boolean change(String mode, String colour, boolean extend) {
        return Boolean.TRUE.equals(configure.invoke(Arrays.asList(mode, colour, extend)));
    }

    private static int fill(View decor) {
        ColorDrawable layer = (ColorDrawable) decor.overlay.drawable;
        assert layer.width == decor.w && layer.height == decor.insets.top;
        return layer.getColor();
    }

    private void modern() {
        Window w = main.window;
        View d = w.decor;
        int translucent = WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS;
        w.addFlags(translucent | 32);
        d.flags = 512;
        w.content.y = 74;
        w.content.bg = new ColorDrawable(0xff123456);
        SeamlessBar.plugin.begin.invoke(this);
        assert w.colour == 0xff232428;
        d.obs.layout.onGlobalLayout();
        d.obs.focus.onWindowFocusChanged(true);
        d.flush();
        assert w.colour == 0 && !w.contrast && w.getAttributes().flags == 32;
        assert d.flags == (512 | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        assert fill(d) == 0xff123456;
        assert d.task == null;
        w.content.bg = new ColorDrawable(0xff232428);
        d.layout();
        assert fill(d) == 0xff101f34;

        // An edge-to-edge wallpaper needs no paint at all.
        w.content.y = 0;
        w.content.bg = new Drawable();
        d.layout();
        assert d.overlay.drawable == null;
        View spacer = new View();
        spacer.h = 74;
        spacer.bg = new ColorDrawable(0xff232428);
        w.content.children.add(spacer);
        d.layout();
        assert fill(d) == 0xff101f34;
        assert !change("other", "#334455", false);
        assert !change("colour", "#abc", false);
        assert d.task == null;

        assert change("colour", "#FFFFFF", false);
        d.flush();
        assert d.flags == 512 && fill(d) == 0xffffffff && w.controller.flags == 24;
        d.w = 1536;
        d.h = 709;
        d.insets.top = 38;
        d.layout();
        assert fill(d) == 0xffffffff;
        d.insets.visible = false;
        d.layout();
        assert d.overlay.drawable == null && w.controller.flags == 16;
        d.insets.visible = true;
        main.pip = true;
        d.layout();
        assert d.overlay.drawable == null;
        main.pip = false;
        d.layout();
        assert fill(d) == 0xffffffff;
        assert change("clear", "#FFFFFF", false);
        d.flush();
        assert d.overlay.drawable == null && w.controller.flags == 16;

        // Leave unrelated windows untouched and follow a recreated launcher.
        Activity unrelated = new Activity() {};
        main.app.listener.onActivityResumed(unrelated);
        assert unrelated.window.decor.task == null;
        assert change("colour", "#F0F0F0", true);
        Activity replacement = new Activity();
        replacement.app = main.app;
        main.app.listener.onActivityResumed(replacement);
        assert d.task == null && d.obs.layout == null && d.obs.focus == null;
        assert w.colour == 0xff232428 && w.contrast && w.getAttributes().flags == (translucent | 32);
        main.app.listener.onActivityDestroyed(main);
        View next = replacement.window.decor;
        next.flush();
        assert fill(next) == 0xfff0f0f0 && next.flags == 0;
        next.obs.layout.onGlobalLayout();
        SeamlessBar.plugin.end.invoke(this);
        assert main.app.listener == null && next.overlay.drawable == null;
        assert next.task == null && next.obs.layout == null && next.obs.focus == null;
        assert replacement.window.controller.flags == 16 && replacement.window.colour == 0xff232428;
        assert !change("clear", "#112233", true);
        attach.invoke(main);
        assert d.task == null && main.app.listener == null;
    }

    private void legacy() {
        Build.VERSION.SDK_INT = 28;
        View d = main.window.decor;
        d.flags = View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | 512;
        main.window.content.y = 74;
        SeamlessBar.plugin.begin.invoke(this);
        assert change("colour", "#FFFFFF", true);
        d.flush();
        assert (d.flags & View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR) != 0;
        assert fill(d) == 0xffffffff;
        d.flags |= View.SYSTEM_UI_FLAG_FULLSCREEN;
        d.layout();
        assert d.overlay.drawable == null;
        SeamlessBar.plugin.end.invoke(this);
        assert d.flags == (View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | 512 | View.SYSTEM_UI_FLAG_FULLSCREEN);
        assert main.window.colour == 0xff232428;
    }

    public static void main(String[] args) {
        new BarTest().modern();
        new BarTest().legacy();
    }
}
