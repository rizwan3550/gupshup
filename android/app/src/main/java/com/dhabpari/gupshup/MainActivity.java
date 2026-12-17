package com.dhabpari.gupshup;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SpeakerPhonePlugin.class);
        super.onCreate(savedInstanceState);
        IncomingCallService.ensureChannel(this);
        // The activity being created or resumed for ANY reason (tapping
        // Accept/Decline on the call notification, or just opening the app
        // manually while it's ringing) means the user has seen the call --
        // stop the ringtone/foreground service right away rather than
        // waiting for its own timeout.
        IncomingCallService.stopRinging(this);
    }

    @Override
    public void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        IncomingCallService.stopRinging(this);
    }
}
