package com.dhabpari.gupshup;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

// Fires when the user swipes away the incoming-call notification without
// tapping Accept/Decline -- stops the ringtone/foreground service so it
// doesn't keep ringing after the user has clearly dismissed it.
public class CallNotificationDismissReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        IncomingCallService.stopRinging(context);
    }
}
