# Error Prone's compile-time annotations, pulled in by the test libraries, name javax.lang.model, which
# Android never has. R8 stops on the missing class when the release test APK is shrunk (#1672).
-dontwarn javax.lang.model.element.Modifier
