package org.ledgerchat.app;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class LaunchUrlsTest {
    private static final String HOME = "https://ledgerchat.org/chat?source=twa";

    private static void opens(String expected, String asked) {
        assertEquals(expected, LaunchUrls.safe(asked, HOME));
    }

    @Test public void opensHomeWithoutAnAddress() {
        opens(HOME, null);
        opens(HOME, HOME);
        opens(HOME, "https://ledgerchat.org");
    }

    @Test public void keepsALinkOfOurSiteWithTheEdition() {
        opens("https://ledgerchat.org/join/abc?source=twa", "https://ledgerchat.org/join/abc");
        opens("https://ledgerchat.org/u?source=twa&id=7#k=1", "https://ledgerchat.org/u?id=7#k=1");
        opens("https://ledgerchat.org/chat?source=twa&to=0xa1", "https://LEDGERCHAT.org/chat?to=0xa1");
    }

    @Test public void aLinkCannotChooseTheEdition() {
        opens("https://ledgerchat.org/chat?source=twa", "https://ledgerchat.org/chat?source=twa-full");
        opens("https://ledgerchat.org/chat?source=twa&a=1", "https://ledgerchat.org/chat?a=1&SOURCE=web&source=x");
        opens("https://ledgerchat.org/chat?source=twa", "https://ledgerchat.org/chat?%73ource=twa-full");
    }

    @Test public void anotherAppCannotOpenAnotherSite() {
        for (String bad : new String[] {
                "https://evil.example/chat", "http://ledgerchat.org/chat", "https://ledgerchat.org.evil.example/",
                "https://ledgerchat.org@evil.example/", "https://user@ledgerchat.org/chat", "https://ledgerchat.org:8443/chat",
                "https://ledgerchat.org//evil.example", "javascript:alert(1)", "intent://ledgerchat.org/chat", "file:///sdcard/x",
                "content://x/y", "ledgerchat.org/chat", "", "https://ledgerchat.org/\\evil", "https://", "mailto:a@b.c" }) {
            opens(HOME, bad);
        }
    }
}
