package dev.kalugaman.strategist;

import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Back is a swipe from the screen's edge, as a quick drag of the map often is: it must not
        // close the game. The installed web app holds it in the client's back-gesture.ts.
        getOnBackPressedDispatcher()
            .addCallback(
                this,
                new OnBackPressedCallback(true) {
                    @Override
                    public void handleOnBackPressed() {}
                }
            );
    }
}
