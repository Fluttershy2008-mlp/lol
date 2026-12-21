/* SPDX-License-Identifier: MIT */
package dev.fluttershy2008.statusbar;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewTreeObserver;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;

/** One main window. A drawable in the decor overlay cannot take input or obscure system icons. */
@SuppressWarnings("deprecation")
final class WindowBar implements Runnable, ViewTreeObserver.OnGlobalLayoutListener,
        ViewTreeObserver.OnWindowFocusChangeListener {
    private static final int LAYOUT = View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN;
    private static final int LIGHT = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
    private static final int TRANSLUCENT = WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS;
    final Activity activity;
    private final Window window;
    private final View decor;
    private final int[] location = new int[2];
    private final ColorDrawable fill = new ColorDrawable(Color.TRANSPARENT);
    private boolean queued, closed, painted, addedLayout, removedContrast, removedTranslucent;
    private boolean savedLight, lastLight, changedIcons;
    private int restoreColour, colour, budget;
    private String mode;
    private boolean extend;

    WindowBar(Activity activity) {
        this.activity = activity;
        window = activity.getWindow();
        decor = window.getDecorView();
        ViewTreeObserver observer = decor.getViewTreeObserver();
        observer.addOnGlobalLayoutListener(this);
        observer.addOnWindowFocusChangeListener(this);
    }

    void configure(String mode, int colour, boolean extend) {
        this.mode = mode;
        this.colour = colour;
        this.extend = extend;
        if (!extend) restoreLayout();
        schedule();
    }

    private void schedule() {
        if (queued || closed) return;
        queued = true;
        decor.postOnAnimation(this);
    }

    @Override public void onGlobalLayout() { schedule(); }
    @Override public void onWindowFocusChanged(boolean focused) { if (focused) schedule(); }

    private int height() {
        if (Build.VERSION.SDK_INT < 23) return 0;
        WindowInsets insets = decor.getRootWindowInsets();
        if (insets == null) return 0;
        if (Build.VERSION.SDK_INT >= 30) {
            int status = WindowInsets.Type.statusBars();
            if (!insets.isVisible(status) || insets.isVisible(WindowInsets.Type.captionBar())) return 0;
            return insets.getInsets(status).top;
        }
        return (decor.getSystemUiVisibility() & View.SYSTEM_UI_FLAG_FULLSCREEN) == 0
            ? insets.getSystemWindowInsetTop() : 0;
    }

    @Override public void run() {
        queued = false;
        if (closed || !decor.isAttachedToWindow() || activity.isDestroyed()) return;
        int h = height(), width = decor.getWidth();
        if (h <= 0 || width <= 0 || h * 3 >= decor.getHeight()
            || (window.getAttributes().flags & WindowManager.LayoutParams.FLAG_FULLSCREEN) != 0
            || (Build.VERSION.SDK_INT >= 26 && activity.isInPictureInPictureMode())) {
            unpaint();
            return;
        }
        // Older windows paint a colour. Edge-to-edge windows can still ask
        // Android for a contrast scrim even when the actual colour is clear.
        if ((window.getAttributes().flags & TRANSLUCENT) != 0) {
            removedTranslucent = true;
            window.clearFlags(TRANSLUCENT);
        }
        int old = window.getStatusBarColor();
        if (old != Color.TRANSPARENT) {
            restoreColour = old;
            window.setStatusBarColor(Color.TRANSPARENT);
        }
        if (Build.VERSION.SDK_INT >= 29 && window.isStatusBarContrastEnforced()) {
            removedContrast = true;
            window.setStatusBarContrastEnforced(false);
        }

        View content = window.findViewById(android.R.id.content);
        if (content == null || content.getWidth() <= 0) { unpaint(); return; }
        content.getLocationInWindow(location);
        int top = location[1];
        int flags = decor.getSystemUiVisibility();
        // Discord already reserves the safe area inside its own header. Only
        // request top-edge layout when Android offsets the entire app by it
        // again. Never consume other insets or resize the keyboard/navigation bar.
        if (extend && Math.abs(top - h) <= 1 && (flags & LAYOUT) == 0) {
            addedLayout = true;
            decor.setSystemUiVisibility(flags | LAYOUT);
            decor.requestApplyInsets();
        }
        if ("clear".equals(mode)) { unpaint(); return; }
        if ("colour".equals(mode)) { paint(width, h, colour); return; }

        // A separate app-drawn status spacer can remain even on API 35+.
        // If the same surface already spans the edge, keep the wallpaper.
        budget = 64;
        View above = surface(content, h / 2, width, 0);
        budget = 64;
        View below = surface(content, h + 1, width, 0);
        boolean spacer = above != null && above != below && Math.abs(above.getHeight() - h) <= 1;
        boolean gap = Math.abs(top - h) <= 1 || Math.abs(top + content.getPaddingTop() - h) <= 1;
        // Some builds offset the React surface inside the content frame.
        // A full-width header beginning at the inset can leave the activity's
        // unthemed background exposed even when the frame itself starts at 0.
        if (!gap && below != null && below != above && (above == null || solid(above) != 0)) {
            below.getLocationInWindow(location);
            gap = Math.abs(location[1] - h) <= 1;
        }
        if (!gap && !spacer) { unpaint(); return; }
        int match = solid(below);
        // A transparent header may expose the same unthemed window backdrop
        // that produced the strip. Use the selected fallback in that case.
        paint(width, h, match != 0 && match != restoreColour ? match : colour);
    }

    // Only examine broad, visible containers crossing the top edge. No
    // screenshots, message reads or per-frame traversals of the chat list.
    private View surface(View view, int y, int width, int depth) {
        if (--budget < 0 || depth > 12 || view.getVisibility() != View.VISIBLE
            || view.getAlpha() == 0 || view.getWidth() < width * 0.75f) return null;
        view.getLocationInWindow(location);
        int x = location[0], top = location[1];
        if (x > width / 2 || x + view.getWidth() <= width / 2 || y < top || y >= top + view.getHeight()) return null;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = group.getChildCount() - 1; i >= 0 && budget > 0; i--) {
                View hit = surface(group.getChildAt(i), y, width, depth + 1);
                if (hit != null) return hit;
            }
        }
        return view.getBackground() != null ? view : null;
    }

    private static int solid(View view) {
        if (view == null) return 0;
        Drawable background = view.getBackground();
        if (!(background instanceof ColorDrawable)) return 0;
        int rgb = ((ColorDrawable) background).getColor();
        return Color.alpha(rgb) == 255 ? rgb : 0;
    }

    private void paint(int width, int height, int rgb) {
        if (fill.getColor() != rgb) fill.setColor(rgb);
        fill.setBounds(0, 0, width, height);
        if (!painted) {
            decor.getOverlay().add(fill);
            painted = true;
        }
        boolean light = 299 * Color.red(rgb) + 587 * Color.green(rgb) + 114 * Color.blue(rgb) >= 150000;
        boolean now = lightIconsFlag();
        if (!changedIcons || now != lastLight) savedLight = now;
        if (now != light) setLight(light);
        changedIcons = true;
        lastLight = light;
    }

    private boolean lightIconsFlag() {
        if (Build.VERSION.SDK_INT >= 30 && window.getInsetsController() != null)
            return (window.getInsetsController().getSystemBarsAppearance()
                & WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS) != 0;
        return (decor.getSystemUiVisibility() & LIGHT) != 0;
    }

    private void setLight(boolean value) {
        if (Build.VERSION.SDK_INT >= 30 && window.getInsetsController() != null) {
            int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS;
            window.getInsetsController().setSystemBarsAppearance(value ? mask : 0, mask);
        } else {
            int flags = decor.getSystemUiVisibility();
            decor.setSystemUiVisibility(value ? flags | LIGHT : flags & ~LIGHT);
        }
    }

    private void unpaint() {
        if (painted) decor.getOverlay().remove(fill);
        painted = false;
        if (changedIcons && lightIconsFlag() == lastLight && savedLight != lastLight) setLight(savedLight);
        changedIcons = false;
    }

    private void restoreLayout() {
        if (!addedLayout) return;
        addedLayout = false;
        decor.setSystemUiVisibility(decor.getSystemUiVisibility() & ~LAYOUT);
        decor.requestApplyInsets();
    }

    void close() {
        closed = true;
        decor.removeCallbacks(this);
        ViewTreeObserver observer = decor.getViewTreeObserver();
        if (observer.isAlive()) {
            observer.removeOnGlobalLayoutListener(this);
            observer.removeOnWindowFocusChangeListener(this);
        }
        unpaint();
        restoreLayout();
        if (removedTranslucent) window.addFlags(TRANSLUCENT);
        if (restoreColour != 0 && window.getStatusBarColor() == 0) window.setStatusBarColor(restoreColour);
        if (removedContrast && Build.VERSION.SDK_INT >= 29) window.setStatusBarContrastEnforced(true);
    }
}
