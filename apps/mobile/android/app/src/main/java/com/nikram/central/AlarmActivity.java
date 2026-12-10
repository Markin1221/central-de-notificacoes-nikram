package com.nikram.central;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Full-screen alarm shown over the lock screen, like an alarm clock. */
public class AlarmActivity extends Activity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
            KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
            if (km != null) km.requestDismissKeyguard(this, null);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        String title = getIntent().getStringExtra(AlarmService.EXTRA_TITLE);
        String body = getIntent().getStringExtra(AlarmService.EXTRA_BODY);
        // Opened from the fallback notification: make sure the sound is playing.
        AlarmService.start(this, title, body);

        float dp = getResources().getDisplayMetrics().density;
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.rgb(42, 6, 8));
        int pad = (int) (28 * dp);
        root.setPadding(pad, pad, pad, pad);

        TextView bell = text("🚨", 64, false);
        TextView t = text(title == null ? "Urgente" : title, 26, true);
        TextView b = text(body == null ? "" : body, 19, false);
        b.setPadding(0, (int) (12 * dp), 0, (int) (36 * dp));
        root.addView(bell);
        root.addView(t);
        root.addView(b);

        Button open = button("Abrir conversa", Color.WHITE, Color.rgb(155, 15, 20), dp);
        open.setOnClickListener(v -> {
            AlarmService.stop(this);
            startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP));
            finish();
        });
        Button stop = button("Parar alarme", Color.argb(45, 255, 255, 255), Color.WHITE, dp);
        stop.setOnClickListener(v -> { AlarmService.stop(this); finish(); });
        root.addView(open);
        root.addView(stop);
        setContentView(root);
    }

    private TextView text(String s, int sp, boolean bold) {
        TextView v = new TextView(this);
        v.setText(s);
        v.setTextSize(sp);
        v.setTextColor(Color.WHITE);
        v.setGravity(Gravity.CENTER);
        if (bold) v.setTypeface(Typeface.DEFAULT_BOLD);
        return v;
    }

    private Button button(String s, int bg, int fg, float dp) {
        Button v = new Button(this);
        v.setText(s);
        v.setAllCaps(false);
        v.setTextSize(18);
        v.setTextColor(fg);
        v.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(bg);
        shape.setCornerRadius(30 * dp);
        v.setBackground(shape);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (int) (58 * dp));
        lp.topMargin = (int) (12 * dp);
        v.setLayoutParams(lp);
        return v;
    }

    @Override
    public void onBackPressed() {
        // Back does not dismiss the alarm; the user has to choose.
    }
}
