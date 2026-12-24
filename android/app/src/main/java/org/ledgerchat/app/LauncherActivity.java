package org.ledgerchat.app;

import android.net.Uri;

/**
 * Opens ledgerchat.org full screen. Every address it opens carries app=play, so the site knows it is inside the app and leaves
 * out everything about money (lib/platform/play-edition.ts).
 */
public class LauncherActivity extends com.google.androidbrowserhelper.trusted.LauncherActivity {
    private static final String PARAM = "app";
    private static final String PLAY = "play";

    @Override
    protected Uri getLaunchingUrl() {
        Uri uri = super.getLaunchingUrl();
        if (uri == null || !uri.isHierarchical() || PLAY.equals(uri.getQueryParameter(PARAM))) return uri;
        return uri.buildUpon().appendQueryParameter(PARAM, PLAY).build();
    }
}
