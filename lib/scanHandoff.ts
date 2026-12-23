/**
 * A food scan started on another page, waiting for the Diet page to carry it out.
 * It lives in memory only: moving between pages keeps it, a reload drops it.
 */
export type ScanHandoff = { kind: "live" } | { kind: "file"; file: File };

let pending: ScanHandoff | null = null;

export const handOffScan = (scan: ScanHandoff) => {
  pending = scan;
};

export const peekScan = () => pending;

/** Claims the waiting scan. True only for the caller that gets it. */
export const takeScan = (scan: ScanHandoff) => {
  if (pending !== scan) return false;
  pending = null;
  return true;
};
