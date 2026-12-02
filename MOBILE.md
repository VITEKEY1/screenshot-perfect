# Mobile wrapping

The game uses a browser canvas, pointer events, and an offline `localStorage` save. It has no server or sign-in dependency. The React shell uses TanStack Start; combat uses the fixed-step Kontra loop.

For Capacitor or Cordova, host the published HTTPS app in the wrapper and lock orientation to portrait. Allow Web Audio after a user gesture and preserve WebView storage. Validate safe-area insets and interruptions on actual iOS and Android devices before a store release.

Rewarded ads are explicitly **simulations**, not live AdMob ads. The `reward(action)` flow in the home screen pauses behind a two-second reward screen. Replace that flow with the native rewarded-ad plugin, call the action only on a verified reward callback, and handle cancellation/failure without granting the reward. The free chest grants 250 gold and has a five-minute offline cooldown. Revive is offered for five seconds, once per run, restoring 50% HP and clearing enemies and hostile projectiles.

The game is not packaged as an APK/IPA and no native bridge is installed. Real-device 60 FPS, store compliance, consent, and live ads require device testing and native integration.
