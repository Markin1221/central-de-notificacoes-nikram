package com.nikram.central;

import androidx.annotation.NonNull;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/**
 * Replaces the Capacitor push service: urgent alarms ("alarm" = "1" in the data) ring like an
 * alarm clock even with the app closed; everything else goes to the normal Capacitor handling.
 */
public class AlarmMessagingService extends MessagingService {

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        Map<String, String> data = remoteMessage.getData();
        if ("1".equals(data.get("alarm"))) {
            AlarmService.start(this, data.get("title"), data.get("body"));
            return;
        }
        super.onMessageReceived(remoteMessage);
    }
}
