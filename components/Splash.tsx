/**
 * The first thing on screen when the app is opened: the mark, drawing itself. It is plain
 * HTML in the page, so it shows before any script has run. `lib/launch.ts` decides when
 * it leaves, and the stylesheet (`#splash`) does the rest.
 *
 * The phone shell shows the same empty ring while the page is on its way, in the same
 * place, and the script tells it when this one is on screen so it can step aside.
 */
const TELL_SHELL = `(function(){var w=window.ReactNativeWebView;if(!w)return;requestAnimationFrame(function(){requestAnimationFrame(function(){try{w.postMessage('{"type":"splash"}')}catch(e){}})})})()`;

export function Splash() {
  return (
    <>
      <div id="splash" aria-hidden="true">
        <div className="mark">
          <svg width="96" height="96" viewBox="0 0 48 48" fill="none">
            <circle cx="24" cy="24" r="17" stroke="rgb(255 255 255 / 0.14)" strokeWidth="6" />
            <path
              className="arc"
              pathLength={1}
              d="M24 7a17 17 0 1 1-14.7 8.5"
              stroke="#f2f1ec"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <path
              className="tick"
              pathLength={1}
              d="M17 24.5l5 5 9.5-10.5"
              stroke="#f4f6f8"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <p className="word">RepHold</p>
        </div>
      </div>
      <script dangerouslySetInnerHTML={{ __html: TELL_SHELL }} />
    </>
  );
}
