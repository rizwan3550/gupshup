package com.dhabpari.gupshup;

import android.content.Context;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.List;

// Web-only setSinkId() can't actually flip the speakerphone on most
// Android WebViews -- it only works where the OS exposes a distinctly
// labeled "Speaker"/"Earpiece" audio output device, which many real
// phones don't. AudioManager is the real control for this and isn't
// reachable from plain web APIs at all, hence this plugin.
@CapacitorPlugin(name = "SpeakerPhone")
public class SpeakerPhonePlugin extends Plugin {
    @PluginMethod
    public void setSpeakerphoneOn(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", true));
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (am != null) {
            // MODE_IN_COMMUNICATION is what actually makes audio routing
            // apply for a VoIP-style call; MODE_NORMAL ignores it.
            am.setMode(AudioManager.MODE_IN_COMMUNICATION);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                // setSpeakerphoneOn() is effectively deprecated starting
                // Android 12 -- audio routing moved to
                // setCommunicationDevice(), and the legacy call is
                // unreliable (often a silent no-op) on real Android 12+
                // devices, which is almost certainly why this never worked
                // despite MODE_IN_COMMUNICATION being set correctly.
                int wantType = on ? AudioDeviceInfo.TYPE_BUILTIN_SPEAKER : AudioDeviceInfo.TYPE_BUILTIN_EARPIECE;
                AudioDeviceInfo match = null;
                List<AudioDeviceInfo> devices = am.getAvailableCommunicationDevices();
                for (AudioDeviceInfo d : devices) {
                    if (d.getType() == wantType) { match = d; break; }
                }
                boolean applied = match != null && am.setCommunicationDevice(match);
                if (!applied) am.setSpeakerphoneOn(on);
            } else {
                am.setSpeakerphoneOn(on);
            }
        }
        JSObject ret = new JSObject();
        ret.put("value", on);
        call.resolve(ret);
    }

    @PluginMethod
    public void reset(PluginCall call) {
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (am != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                am.clearCommunicationDevice();
            } else {
                am.setSpeakerphoneOn(false);
            }
            am.setMode(AudioManager.MODE_NORMAL);
        }
        call.resolve();
    }
}
