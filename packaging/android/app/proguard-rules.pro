# The candidate runs the native instrumentation tests against the release build (#1672), so members those
# tests reach from outside the app must survive shrinking. Each has one caller in the app, which R8 would
# otherwise inline and remove, and the test reads the port field by name.
-keepclassmembers class io.github.raymondnassar.recappage.prototype.MainActivity {
    private android.webkit.WebMessagePort port;
    static java.util.ArrayList readerBrowsers(android.content.pm.PackageManager);
    static android.content.pm.ResolveInfo defaultReaderBrowser(android.content.pm.PackageManager, java.util.ArrayList);
}

# The release test APK leaves out every library the app already ships and loads it from the app instead.
# CI rehearsal 47004227608 crashed before its first test because R8 had removed androidx.tracing.Trace,
# which AndroidJUnitRunner calls at startup, along with 58 other library classes the tests reach. The
# candidate inspection now fails when the test APK names a class the shrunk app does not define.
-keep class androidx.tracing.** { *; }
-keep class androidx.concurrent.futures.** { *; }
-keep class kotlin.** { *; }
-keep class kotlinx.coroutines.** { *; }
-keep interface com.google.common.util.concurrent.ListenableFuture { *; }

# Keep line numbers so a Play crash report maps to the source line through the mapping the bundle carries.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
