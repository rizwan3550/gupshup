package com.dhabpari.gupshup;

import android.content.Context;
import android.media.AudioManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Web-only setSinkId() can't actually flip the speakerphone on most
// Android WebViews -- it only works where the OS exposes a distinctly
// labeled "Speaker"/"Earpiece" audio output device, which many real
// phones don't. AudioManager.setSpeakerphoneOn() is the real control for
// this and isn't reachable from plain web APIs at all, hence this plugin.
@CapacitorPlugin(name = "SpeakerPhone")
public class SpeakerPhonePlugin extends Plugin {
    @PluginMethod
    public void setSpeakerphoneOn(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", true));
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (am != null) {
            // MODE_IN_COMMUNICATION is what actually makes setSpeakerphoneOn
            // take effect for a VoIP-style call; MODE_NORMAL ignores it.
            am.setMode(AudioManager.MODE_IN_COMMUNICATION);
            am.setSpeakerphoneOn(on);
        }
        JSObject ret = new JSObject();
        ret.put("value", on);
        call.resolve(ret);
    }

    @PluginMethod
    public void reset(PluginCall call) {
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (am != null) {
            am.setSpeakerphoneOn(false);
            am.setMode(AudioManager.MODE_NORMAL);
        }
        call.resolve();
    }
}
