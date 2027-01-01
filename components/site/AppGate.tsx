/**
 * The landing pages are for the open web. Inside the phone app, or the app added to a home
 * screen, a signed-out person wants the sign-in screen instead. Plain script in the page, so it
 * runs under the splash, before the landing page is ever seen.
 */
const TO_SIGN_IN = `(function(){try{var s=window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches;if(window.ReactNativeWebView||s||navigator.standalone)location.replace('/login')}catch(e){}})()`;

export function AppGate() {
  return <script dangerouslySetInnerHTML={{ __html: TO_SIGN_IN }} />;
}
