package com.dhabpari.gupshup;

import android.content.Intent;
import androidx.annotation.NonNull;
import com.capacitorjs.plugins.pushnotifications.PushNotificationsPlugin;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

// Replaces @capacitor/push-notifications' own MessagingService (removed
// via tools:node="remove" in AndroidManifest.xml -- an app can only have
// one service registered for com.google.firebase.MESSAGING_EVENT).
// Incoming-call data messages (dispatch route in gupshup's
// api/push/dispatch, event_type='call') are sent data-only, no
// `notification` key, specifically so they always reach onMessageReceived
// here -- even backgrounded or killed -- instead of only showing a plain
// system-tray entry. Every other message is forwarded to
// PushNotificationsPlugin exactly like the removed service did, so normal
// chat-notification behavior (foreground toast, tap-to-deep-link) is
// unchanged.
public class GupshupFirebaseMessagingService extends FirebaseMessagingService {

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        Map<String, String> data = remoteMessage.getData();
        if ("incoming_call".equals(data.get("type"))) {
            Intent serviceIntent = new Intent(this, IncomingCallService.class);
            serviceIntent.putExtra("callId", data.get("callId"));
            serviceIntent.putExtra("callKind", data.get("callKind"));
            serviceIntent.putExtra("callerName", data.get("callerName"));
            androidx.core.content.ContextCompat.startForegroundService(this, serviceIntent);
            return;
        }
        PushNotificationsPlugin.sendRemoteMessage(remoteMessage);
    }

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        PushNotificationsPlugin.onNewToken(token);
    }
}
