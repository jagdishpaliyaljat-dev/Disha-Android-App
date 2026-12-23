package com.rajexam.prep;

import android.app.Activity;
import android.util.Log;
import androidx.annotation.NonNull;
import androidx.credentials.CreateCredentialResponse;
import androidx.credentials.CreatePasswordRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.GetPasswordOption;
import androidx.credentials.PasswordCredential;
import androidx.credentials.exceptions.CreateCredentialCancellationException;
import androidx.credentials.exceptions.CreateCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "PasswordVault")
public class PasswordVaultPlugin extends Plugin {

    private static final String LOG_TAG = "PasswordVaultPlugin";
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void savePassword(PluginCall call) {
        String email = call.getString("email");
        String password = call.getString("password");

        if (email == null || email.trim().isEmpty() || password == null || password.isEmpty()) {
            JSObject res = new JSObject();
            res.put("saved", false);
            res.put("error", "Missing email or password");
            call.resolve(res);
            return;
        }

        Activity activity = getActivity();
        if (activity == null) {
            JSObject res = new JSObject();
            res.put("saved", false);
            res.put("error", "No active activity");
            call.resolve(res);
            return;
        }

        try {
            CredentialManager credentialManager = CredentialManager.create(activity);
            CreatePasswordRequest request = new CreatePasswordRequest(email.trim(), password);

            credentialManager.createCredentialAsync(
                activity,
                request,
                null,
                executor,
                new CredentialManagerCallback<CreateCredentialResponse, CreateCredentialException>() {
                    @Override
                    public void onResult(CreateCredentialResponse result) {
                        JSObject res = new JSObject();
                        res.put("saved", true);
                        call.resolve(res);
                    }

                    @Override
                    public void onError(@NonNull CreateCredentialException e) {
                        JSObject res = new JSObject();
                        res.put("saved", false);
                        if (e instanceof CreateCredentialCancellationException) {
                            res.put("cancelled", true);
                        } else {
                            Log.w(LOG_TAG, "savePassword error: " + e.getMessage());
                            res.put("error", e.getMessage());
                        }
                        call.resolve(res);
                    }
                }
            );
        } catch (Exception e) {
            Log.w(LOG_TAG, "savePassword exception: " + e.getMessage());
            JSObject res = new JSObject();
            res.put("saved", false);
            res.put("error", e.getMessage());
            call.resolve(res);
        }
    }

    @PluginMethod
    public void getSavedPassword(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            JSObject res = new JSObject();
            res.put("found", false);
            call.resolve(res);
            return;
        }

        try {
            CredentialManager credentialManager = CredentialManager.create(activity);
            GetCredentialRequest request = new GetCredentialRequest.Builder()
                .addCredentialOption(new GetPasswordOption())
                .build();

            credentialManager.getCredentialAsync(
                activity,
                request,
                null,
                executor,
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(GetCredentialResponse result) {
                        Credential credential = result.getCredential();
                        JSObject res = new JSObject();
                        if (credential instanceof PasswordCredential) {
                            PasswordCredential pc = (PasswordCredential) credential;
                            res.put("found", true);
                            res.put("email", pc.getId());
                            res.put("password", pc.getPassword());
                        } else {
                            res.put("found", false);
                        }
                        call.resolve(res);
                    }

                    @Override
                    public void onError(@NonNull GetCredentialException e) {
                        JSObject res = new JSObject();
                        res.put("found", false);
                        if (e instanceof GetCredentialCancellationException) {
                            res.put("cancelled", true);
                        } else if (!(e instanceof NoCredentialException)) {
                            Log.w(LOG_TAG, "getSavedPassword error: " + e.getMessage());
                            res.put("error", e.getMessage());
                        }
                        call.resolve(res);
                    }
                }
            );
        } catch (Exception e) {
            Log.w(LOG_TAG, "getSavedPassword exception: " + e.getMessage());
            JSObject res = new JSObject();
            res.put("found", false);
            call.resolve(res);
        }
    }
}
