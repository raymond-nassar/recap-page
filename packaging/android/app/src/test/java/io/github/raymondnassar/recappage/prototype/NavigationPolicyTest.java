package io.github.raymondnassar.recappage.prototype;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;

public final class NavigationPolicyTest {
    private static int checks;

    private static void check(boolean condition, String label) {
        checks++;
        if (!condition) throw new AssertionError(label);
    }

    public static void main(String[] args) {
        String origin = "http://127.0.0.1:8787";
        NavigationPolicy policy = new NavigationPolicy(origin);
        if (args.length == 1 && args[0].equals("--traversal-only")) {
            check(policy.assetPath(origin + "/../index.html") == null, "Parent traversal is rejected");
            System.out.println("Traversal policy: " + checks + " check passed");
            return;
        }
        check(policy.isAppPage(origin + "/#settings"), "App hash route");
        check("js/main.js".equals(policy.assetPath(origin + "/js/main.js")), "Shared module");
        for (String url : new String[] {
                "http://user@127.0.0.1:8787/", "http://127.0.0.1:8788/",
                "http://localhost:8787/", "https://127.0.0.1:8787/",
                "http://127.0.0.1:8787.evil/", "file:///index.html", "content://provider/data",
                "javascript:alert(1)", "intent://reader", origin + "/../index.html",
                origin + "/%2e%2e/index.html", origin + "/js%2fmain.js", origin + "/js//main.js",
                origin + "/%252e%252e/index.html", origin + "/%00", origin + "/js\\main.js",
        }) check(policy.assetPath(url) == null, "Reject local bypass: " + url);
        check(!policy.isAppPage(origin + "/open.html"), "Launcher not main page");
        check(policy.isPopupPage(origin + "/open.html?d=1"), "Popup launch");
        check(policy.isPopupAsset("js/lib/apiBase.js"), "Popup settings dependency");
        check(policy.isPopupAsset("js/lib/issuePageUrl.js"), "Popup issue-page dependency");
        check(policy.isPopupAsset("js/lib/readerDestination.js"), "Popup shared cutoff dependency");
        check(policy.isPopupAsset("js/lib/marvelComicsAppUrl.js"), "Popup Marvel Comics app address dependency");
        check(!policy.isPopupAsset("js/lib/marvelComicsApp.js"), "Popup never loads the whole link table");
        check(!policy.isPopupAsset("js/lib/model.js"), "No unrelated popup library module");
        check(policy.isPopupAsset("android/launch.css"), "Package-only popup accessibility stylesheet");
        check(!policy.isPopupAsset("android/bridge.js"), "No popup bridge");
        check(!policy.isPopupAsset("index.html"), "No popup main app");
        check((origin + "/").equals(policy.restoredRoute("https://evil.example/#settings")), "Untrusted restore");
        check((origin + "/#data").equals(policy.restoredRoute(origin + "/index.html#data")), "Restore hash only");
        check(policy.canPickCbl(origin + "/#/add-import", new String[] { ".cbl" }), "Local CBL import permits a document");
        check(policy.canPickCbl(origin + "/index.html#/add-import", new String[] { ".CBL" }), "The explicit app page permits CBL");
        for (String page : new String[] {
                null, "#/add-import", "https://example.test/#/add-import", origin + "/#/data",
                origin + "/open.html#/add-import", origin + "/?q=1#/add-import", origin + "/#/%61dd-import",
        }) check(!policy.canPickCbl(page, new String[] { ".cbl" }), "CBL picker refuses a different page: " + page);
        check(!policy.canPickCbl(origin + "/#/add-import", new String[] { ".json", ".cbl" }),
                "Only the dedicated CBL input may use the wildcard provider filter");
        check(!policy.canPickCbl(origin + "/#/add-import", new String[] { ".json" }), "JSON restores keep their own filter");
        check(!policy.isOfficialReader("https://read.marvel.com/#/book/1"), "#1601: no Marvel Unlimited reader handoff");
        check(policy.isOfficialReader("https://www.marvel.com/comics/issue/6482"), "Info page handoff kept");
        check(!policy.isOfficialReader("https://read.marvel.com.evil/#/book/1"), "Reader lookalike");
        check(!policy.isOfficialReader("https://user@read.marvel.com/"), "Reader credentials");
        check(!policy.isOfficialReader("http://read.marvel.com/"), "No plain HTTP handoff");
        String marvelIssue = "marvelunlimited://issue/drn:src:marvel:unison::prod:"
                + "03baf094-d1bf-4eb6-8533-0840ebc0d0b9";
        check(!policy.isOfficialReader(marvelIssue), "Marvel Unlimited app links are retired");
        check(policy.isOfficialReader("https://www.marvelcomicsapp.com/"), "#1631: exact general Marvel Comics website");
        check(policy.isOfficialReader("https://www.marvelcomicsapp.com:443/"), "#1631: front page on its default port");
        check(!policy.isOfficialReader("https://marvel.webtoon.com/"), "#1631: the retired website is no longer official");
        check(policy.isOfficialReader("https://www.marvelcomicsapp.com/viewer/4879"), "Marvel Comics app comic");
        check(!policy.isOfficialReader("https://www.marvelcomicsapp.com/mu/issues/10441"), "#1601: no Marvel Unlimited issue route");
        check("marvelcomicsapp://viewer?issueId=4879".equals(
                policy.appReaderAddress("https://www.marvelcomicsapp.com/viewer/4879")), "Viewer link maps to the app's reader");
        check("marvelcomicsapp://viewer?issueId=123456789".equals(
                policy.appReaderAddress("https://www.marvelcomicsapp.com:443/viewer/123456789")), "Longest viewer number maps");
        check("com.webtoon.marvelcomics".equals(NavigationPolicy.MARVEL_COMICS_APP_PACKAGE), "Only the Marvel Comics app");
        for (String browserOnly : new String[] {
                null, "", "https://read.marvel.com/#/book/1", "https://marvel.webtoon.com/",
                "https://www.marvelcomicsapp.com/", "https://www.marvelcomicsapp.com:443/",
                "https://www.marvel.com/comics/issue/6482", "https://example.com/viewer/1",
                "https://www.marvelcomicsapp.com/mu/issues/10441", "marvelcomicsapp://viewer?issueId=1"
        }) check(policy.appReaderAddress(browserOnly) == null, "No app address outside viewer links: " + browserOnly);
        for (String rejected : new String[] {
                "https://www.marvelcomicsapp.com/mu/issues/", "https://www.marvelcomicsapp.com/mu/issues/0",
                "https://www.marvelcomicsapp.com/mu/issues/012", "https://www.marvelcomicsapp.com/mu/issues/1234567890",
                "https://www.marvelcomicsapp.com/mu/issues/12/", "https://www.marvelcomicsapp.com/mu/issues/12?x=1",
                "https://www.marvelcomicsapp.com/mu/issues/12#x", "https://www.marvelcomicsapp.com/mu/issues/%31",
                "https://www.marvelcomicsapp.com/mu/12", "https://www.marvelcomicsapp.com/mu/viewer/12",
                "https://marvelcomicsapp.com/mu/issues/12", "https://user@www.marvelcomicsapp.com/mu/issues/12",
                "https://www.marvelcomicsapp.com:8443/mu/issues/12", "http://www.marvelcomicsapp.com/mu/issues/12"
        }) {
            check(!policy.isOfficialReader(rejected), "Reject MU compatibility bypass: " + rejected);
            check(policy.appReaderAddress(rejected) == null, "No app address for MU bypass: " + rejected);
        }
        for (String rejected : new String[] {
                "https://www.marvelcomicsapp.com/viewer/",
                "https://www.marvelcomicsapp.com/viewer/0", "https://www.marvelcomicsapp.com/viewer/012",
                "https://www.marvelcomicsapp.com/viewer/1234567890", "https://www.marvelcomicsapp.com/viewer/12/",
                "https://www.marvelcomicsapp.com/viewer/12?x=1", "https://www.marvelcomicsapp.com/viewer/12#x",
                "https://www.marvelcomicsapp.com/issues/34561", "https://www.marvelcomicsapp.com/viewer/%31",
                "https://marvelcomicsapp.com/viewer/12", "https://www.marvelcomicsapp.com.evil/viewer/12",
                "https://user@www.marvelcomicsapp.com/viewer/12", "https://www.marvelcomicsapp.com:8443/viewer/12",
                "http://www.marvelcomicsapp.com/viewer/12"
        }) {
            check(!policy.isOfficialReader(rejected), "Reject Marvel Comics app bypass: " + rejected);
            check(policy.appReaderAddress(rejected) == null, "No app address for viewer bypass: " + rejected);
        }
        for (String rejected : new String[] {
                null, "", "marvelunlimited://reader/38811", marvelIssue.toUpperCase(),
                "https://marvel.webtoon.com.evil/", "https://user@marvel.webtoon.com/",
                "https://marvel.webtoon.com:8443/", "https://marvel.webtoon.com/path",
                "https://marvel.webtoon.com/?x=1", "https://marvel.webtoon.com/#comic",
                "https://www.marvelcomicsapp.com.evil/", "https://user@www.marvelcomicsapp.com/",
                "https://www.marvelcomicsapp.com:8443/", "https://www.marvelcomicsapp.com:80/",
                "https://www.marvelcomicsapp.com/path", "https://www.marvelcomicsapp.com/index.html",
                "https://www.marvelcomicsapp.com//", "https://www.marvelcomicsapp.com/%2F",
                "https://www.marvelcomicsapp.com/?x=1", "https://www.marvelcomicsapp.com/#comic",
                "https://www.marvelcomicsapp.com/?", "https://www.marvelcomicsapp.com/#",
                "https://www.marvelcomicsapp.com", "https://marvelcomicsapp.com/",
                "http://www.marvelcomicsapp.com/", "https://evil.example/www.marvelcomicsapp.com/",
                marvelIssue + "/", marvelIssue + "?x=1", marvelIssue + "#fragment",
                marvelIssue.replace("prod:", "stage:"), marvelIssue.replace("issue/", "user@issue/"),
                marvelIssue.replace("issue/", "issue:443/"), marvelIssue.replace("drn:", "%64rn:"),
                marvelIssue.replace("marvelunlimited:", "intent:"), "https://evil.example/" + marvelIssue
        }) check(!policy.isOfficialReader(rejected), "Reject reader handoff bypass: " + rejected);
        check(policy.isPopupAsset("android/launcher.js"), "Android launcher entry permitted");
        check(policy.isPopupAsset("android/reader.js"), "Android reader controller permitted");
        check(!policy.isPopupAsset("android/app.js"), "Popup still has no app entry");
        String privacyPolicy = "https://raymond-nassar.github.io/recap-page/privacy.html";
        check(policy.isHttps(privacyPolicy), "Privacy policy opens in the browser");
        check(policy.isHttps(privacyPolicy + "#deleting-your-data"), "Privacy policy section opens in the browser");
        for (String rejected : new String[] {
                "http://raymond-nassar.github.io/recap-page/privacy.html",
                "https://reader@raymond-nassar.github.io/recap-page/privacy.html",
                "https:raymond-nassar.github.io/recap-page/privacy.html",
                "javascript:location='https://raymond-nassar.github.io/recap-page/privacy.html'",
        }) check(!policy.isHttps(rejected), "Privacy policy lookalike stays in the app: " + rejected);
        check(policy.isNetworkSubresource("https://api.example/v1/issues/1"), "Configurable metadata");
        check(policy.isNetworkSubresource("https://i.annihil.us/cover.jpg"), "Cover network");
        check(policy.isNetworkSubresource("http://127.0.0.1:9999/v1/health"), "Existing loopback metadata mirror");
        check(policy.isNetworkSubresource("http://localhost:9999/v1/health"), "Existing localhost metadata mirror");
        check(!policy.isAppPage("http://127.0.0.1:9999/"), "Metadata origin never becomes the app origin");
        check(!policy.isNetworkSubresource("http://api.example/v1/health"), "Plain HTTP remote metadata stays blocked");
        check(!policy.isNetworkSubresource("file:///secret"), "File subresource blocked");
        check(NavigationPolicy.validRequestId("save:1-abc"), "Request identity");
        check(!NavigationPolicy.validRequestId(""), "Empty identity");
        check(NavigationPolicy.validSaveName("recap-backup.json", "application/json"), "Backup filename");
        check(NavigationPolicy.validSaveName("recap-notes.md", "text/markdown"), "Markdown filename");
        check(!NavigationPolicy.validSaveName("../backup.json", "application/json"), "Filename containment");
        check(!NavigationPolicy.validSaveName("backup.html", "text/plain"), "Wrong text extension");
        check(!NavigationPolicy.validSaveName("backup.json", "image/png"), "No binary exports");
        check(NavigationPolicy.boundedText("Résumé 📚"), "UTF-8 content");
        check(!NavigationPolicy.boundedText(null), "Missing content");
        check(Arrays.equals(NavigationPolicy.utf8Bytes("Résumé 📚"), "Résumé 📚".getBytes(StandardCharsets.UTF_8)),
                "TextEncoder-compatible UTF-8 bytes");
        check(Arrays.equals(NavigationPolicy.utf8Bytes("\uD800"), "\uFFFD".getBytes(StandardCharsets.UTF_8)),
                "Isolated UTF-16 surrogate replacement");
        check(!NavigationPolicy.boundedText("é".repeat(NavigationPolicy.MAX_SAVE_BYTES / 2 + 1)),
                "UTF-8 bound does not allocate a second oversized byte array");
        check("save-9".equals(NavigationPolicy.requestIdFromPrefix(
                "{\"v\":1,\"kind\":\"save\",\"id\":\"save-9\",\"text\":\"payload\"}")), "Oversize reply identity");
        check(NavigationPolicy.requestIdFromPrefix("{\"v\":1,\"kind\":\"back\",\"id\":\"save-9\",") == null,
                "Only export envelope has a save reply identity");
        System.out.println("NavigationPolicy: " + checks + " checks passed");
    }
}
