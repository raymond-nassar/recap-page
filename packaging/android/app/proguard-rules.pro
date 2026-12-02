# The candidate runs the native instrumentation tests against the release build (#1672), so members those
# tests reach from outside the app must survive shrinking. Each has one caller in the app, which R8 would
# otherwise inline and remove, and the test reads the port field by name.
-keepclassmembers class io.github.raymondnassar.recappage.prototype.MainActivity {
    private android.webkit.WebMessagePort port;
    static java.util.ArrayList readerBrowsers(android.content.pm.PackageManager);
    static android.content.pm.ResolveInfo defaultReaderBrowser(android.content.pm.PackageManager, java.util.ArrayList);
}

# Keep line numbers so a Play crash report maps to the source line through the mapping the bundle carries.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
