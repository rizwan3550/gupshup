package com.dhabpari.gupshup;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.Person;

// Foreground service that owns the incoming-call notification + ringtone
// for as long as a call is ringing. Started by
// GupshupFirebaseMessagingService on a data-only "incoming_call" FCM
// message; stopped either by MainActivity (whenever it's created/resumed
// for ANY reason while this is running -- the user has by definition seen
// the call by then) or CallNotificationDismissReceiver (the user swiped
// the notification away), or after RING_TIMEOUT_MS as a last resort so a
// missed push-delivery window doesn't ring forever.
public class IncomingCallService extends Service {
    static final int NOTIFICATION_ID = 7821;
    private static final String CHANNEL_ID = "incoming_calls";
    private static final long RING_TIMEOUT_MS = 30_000;

    private MediaPlayer ringtonePlayer;
    private Handler timeoutHandler;

    static void stopRinging(Context context) {
        context.stopService(new Intent(context, IncomingCallService.class));
        NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID);
    }

    static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Incoming calls", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Voice and video call invitations");
        channel.setSound(
            RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
            new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build()
        );
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[] { 0, 500, 300, 500, 300, 500 });
        nm.createNotificationChannel(channel);
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        ensureChannel(this);
        if (intent == null) {
            stopSelf();
            return START_NOT_STICKY;
        }

        String callId = intent.getStringExtra("callId");
        String callKind = intent.getStringExtra("callKind");
        String callerName = intent.getStringExtra("callerName");
        if (callId == null) {
            stopSelf();
            return START_NOT_STICKY;
        }

        startForeground(NOTIFICATION_ID, buildNotification(callId, callKind, callerName));
        startRingtone();

        timeoutHandler = new Handler(Looper.getMainLooper());
        timeoutHandler.postDelayed(this::stopSelf, RING_TIMEOUT_MS);

        return START_NOT_STICKY;
    }

    private Notification buildNotification(String callId, String callKind, String callerName) {
        String name = callerName != null ? callerName : "Someone";
        String kindLabel = "video".equals(callKind) ? "Video call" : "Voice call";

        PendingIntent acceptIntent = callActionPendingIntent(callId, "accept", 1);
        PendingIntent declineIntent = callActionPendingIntent(callId, "decline", 2);
        PendingIntent fullScreenIntent = callActionPendingIntent(callId, "view", 3);

        Intent dismissIntent = new Intent(this, CallNotificationDismissReceiver.class);
        PendingIntent deleteIntent = PendingIntent.getBroadcast(
            this, 4, dismissIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Person caller = new Person.Builder().setName(name).build();

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(name)
            .setContentText(kindLabel)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setOngoing(true)
            .setAutoCancel(false)
            .setDeleteIntent(deleteIntent)
            .setFullScreenIntent(fullScreenIntent, true)
            .setStyle(NotificationCompat.CallStyle.forIncomingCall(caller, declineIntent, acceptIntent));

        return builder.build();
    }

    private PendingIntent callActionPendingIntent(String callId, String action, int requestCode) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("gupshup://call/" + callId + "?action=" + action));
        intent.setPackage(getPackageName());
        return PendingIntent.getActivity(this, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private void startRingtone() {
        try {
            Uri ringtoneUri = RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_RINGTONE);
            if (ringtoneUri == null) ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            ringtonePlayer = new MediaPlayer();
            ringtonePlayer.setAudioAttributes(
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            );
            ringtonePlayer.setDataSource(this, ringtoneUri);
            ringtonePlayer.setLooping(true);
            ringtonePlayer.prepare();
            ringtonePlayer.start();
        } catch (Exception e) {
            // Missing/unreadable default ringtone on this device -- the
            // notification (sound + heads-up + full-screen intent) still
            // carries the alert even without this extra looped playback.
        }
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        if (timeoutHandler != null) timeoutHandler.removeCallbacksAndMessages(null);
        if (ringtonePlayer != null) {
            try {
                if (ringtonePlayer.isPlaying()) ringtonePlayer.stop();
            } catch (IllegalStateException ignored) {
            }
            ringtonePlayer.release();
            ringtonePlayer = null;
        }
        NotificationManagerCompat.from(this).cancel(NOTIFICATION_ID);
    }
}
