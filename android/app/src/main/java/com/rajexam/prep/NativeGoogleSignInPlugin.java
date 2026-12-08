package com.rajexam.prep;

import android.app.Activity;
import android.content.Intent;
import android.util.Log;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.auth.api.signin.GoogleSignInStatusCodes;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.tasks.Task;

/**
 * In-app Google Play Services Sign-In fallback for Android 10-15 devices where
 * Jetpack CredentialManager lacks providers or has no cached credentials.
 * Launches the native Google Play Services account picker / sign-in activity
 * without ever opening an external browser or website.
 */
@CapacitorPlugin(name = "NativeGoogleSignIn")
public class NativeGoogleSignInPlugin extends Plugin {

    private static final String LOG_TAG = "NativeGoogleSignIn";

    @PluginMethod
    public void signIn(PluginCall call) {
        String webClientId = call.getString("webClientId");
        if (webClientId == null || webClientId.trim().isEmpty()) {
            JSObject res = new JSObject();
            res.put("success", false);
            res.put("error", "Missing Google Web Client ID configuration.");
            call.resolve(res);
            return;
        }

        Activity activity = getActivity();
        if (activity == null || activity.isFinishing()) {
            JSObject res = new JSObject();
            res.put("success", false);
            res.put("error", "No active Android screen available for Google Sign-In.");
            call.resolve(res);
            return;
        }

        try {
            GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestIdToken(webClientId.trim())
                .requestEmail()
                .requestProfile()
                .build();

            GoogleSignInClient client = GoogleSignIn.getClient(activity, gso);
            // Clear stale cached account selection so account picker prompts reliably
            client.signOut().addOnCompleteListener(activity, ignored -> {
                if (activity.isFinishing()) {
                    JSObject res = new JSObject();
                    res.put("success", false);
                    res.put("error", "Activity closed before Google Sign-In launched.");
                    call.resolve(res);
                    return;
                }
                Intent signInIntent = client.getSignInIntent();
                startActivityForResult(call, signInIntent, "handleGoogleSignInResult");
            });
        } catch (Exception e) {
            Log.e(LOG_TAG, "Failed to launch GoogleSignInClient", e);
            JSObject res = new JSObject();
            res.put("success", false);
            res.put("error", e.getMessage() != null ? e.getMessage() : "Unable to start Google Sign-In.");
            call.resolve(res);
        }
    }

    @ActivityCallback
    private void handleGoogleSignInResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }

        Intent data = result != null ? result.getData() : null;
        int resultCode = result != null ? result.getResultCode() : Activity.RESULT_CANCELED;

        if (data == null && resultCode == Activity.RESULT_CANCELED) {
            JSObject res = new JSObject();
            res.put("success", false);
            res.put("cancelled", true);
            call.resolve(res);
            return;
        }

        try {
            Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(data);
            GoogleSignInAccount account = task.getResult(ApiException.class);
            String idToken = account != null ? account.getIdToken() : null;

            if (idToken == null || idToken.trim().isEmpty()) {
                JSObject res = new JSObject();
                res.put("success", false);
                if (account != null && account.getEmail() != null) {
                    res.put("email", account.getEmail());
                }
                res.put("error", "Google Sign-In completed without an ID token.");
                call.resolve(res);
                return;
            }

            JSObject res = new JSObject();
            res.put("success", true);
            res.put("idToken", idToken);
            if (account.getEmail() != null) {
                res.put("email", account.getEmail());
            }
            if (account.getDisplayName() != null) {
                res.put("displayName", account.getDisplayName());
            }
            if (account.getPhotoUrl() != null) {
                res.put("photoUrl", account.getPhotoUrl().toString());
            }
            call.resolve(res);
        } catch (ApiException e) {
            int code = e.getStatusCode();
            Log.w(LOG_TAG, "GoogleSignIn ApiException status=" + code + ": " + e.getMessage());

            JSObject res = new JSObject();
            res.put("success", false);
            res.put("statusCode", code);

            if (code == GoogleSignInStatusCodes.SIGN_IN_CANCELLED || code == CommonStatusCodes.CANCELED) {
                res.put("cancelled", true);
            } else if (code == CommonStatusCodes.DEVELOPER_ERROR) {
                res.put("error", "Google Sign-In is unavailable on this build (code 10). Please install the official release APK.");
            } else if (code == CommonStatusCodes.NETWORK_ERROR) {
                res.put("error", "Network error while signing in with Google. Please check your internet connection.");
            } else {
                res.put("error", "Google Sign-In failed (" + GoogleSignInStatusCodes.getStatusCodeString(code) + ").");
            }
            call.resolve(res);
        } catch (Exception e) {
            Log.e(LOG_TAG, "Unexpected error handling GoogleSignIn result", e);
            JSObject res = new JSObject();
            res.put("success", false);
            res.put("error", e.getMessage() != null ? e.getMessage() : "Google Sign-In failed.");
            call.resolve(res);
        }
    }
}
