/**
 * Holds the page still behind anything full-screen. Counted, so layers that overlap (a
 * result sheet rising over the scanner) can open and close in any order and the page is
 * let go only when the last one has gone.
 */
let holds = 0;
let before = "";

/** Stops the page scrolling. Call what it returns to let go. */
export function holdPage(): () => void {
  if (holds++ === 0) {
    before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--holds === 0) document.body.style.overflow = before;
  };
}
