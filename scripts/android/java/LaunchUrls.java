package org.ledgerchat.app;

import java.net.URI;
import java.net.URISyntaxException;

/**
 * The address the app opens. Android lets any other app start this one with an address of its choice, so only
 * https pages of our own site pass, and the edition of this version always goes with them (lib/edition/play.ts):
 * a link cannot ask for another one. Plain Java on purpose, so it is tested without a phone.
 */
final class LaunchUrls {
    private LaunchUrls() {}

    /** {@code asked}, or {@code home} when it is not a page of the site {@code home} belongs to. */
    static String safe(String asked, String home) {
        URI start = URI.create(home);
        URI uri;
        try {
            uri = asked == null ? start : new URI(asked);
        } catch (URISyntaxException e) {
            return home;
        }
        boolean ours = "https".equalsIgnoreCase(uri.getScheme())
                && start.getHost().equalsIgnoreCase(uri.getHost())
                && uri.getPort() == -1
                && uri.getRawUserInfo() == null
                && uri.getRawPath() != null
                && !uri.getRawPath().startsWith("//");
        if (!ours) return home;

        StringBuilder query = new StringBuilder(start.getRawQuery());
        if (uri.getRawQuery() != null) {
            for (String part : uri.getRawQuery().split("&")) {
                // An encoded name could hide a second "source": names with "%" are dropped too.
                String name = part.split("=", 2)[0];
                if (name.isEmpty() || name.equalsIgnoreCase("source") || name.contains("%")) continue;
                query.append('&').append(part);
            }
        }
        String path = uri.getRawPath().isEmpty() ? start.getRawPath() : uri.getRawPath();
        String fragment = uri.getRawFragment() == null ? "" : "#" + uri.getRawFragment();
        return "https://" + start.getHost() + path + "?" + query + fragment;
    }
}
