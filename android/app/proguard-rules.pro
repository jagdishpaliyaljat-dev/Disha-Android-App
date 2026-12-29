# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Keep Capacitor Plugin classes and methods for JavaScript-Java reflection bridge
-keep class * extends com.getcapacitor.Plugin {
    public <methods>;
}
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod public *;
    @com.getcapacitor.annotation.ActivityCallback *;
}

# Android Netbanking & UPI deep link callbacks
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-keep class androidx.browser.customtabs.** { *; }
-dontwarn androidx.browser.customtabs.**


# Preserve line number information for debugging production stack traces.
-keepattributes SourceFile,LineNumberTable

# Hide the original source file name while keeping line numbers intact.
-renamesourcefileattribute SourceFile

# Strip verbose/debug/info logs from release builds while keeping warnings and errors (F13).
-assumenosideeffects class android.util.Log {
    public static int v(...);
    public static int d(...);
    public static int i(...);
}
