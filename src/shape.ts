/**
 * Response shaping. A few DataWarehouse-API answers can be huge (observed live:
 * one project had 3,234 overdue PO lines; one WorkOrder has ~80 outstanding PO
 * lines). Returning all of that to an LLM wastes context and makes answers worse,
 * so the long lists are capped here while the summary figures stay complete -
 * and the response always says when it was truncated.
 */

interface OverduePOsResponse {
  lines?: unknown[];
  [key: string]: unknown;
}

export function capOverdueLines(response: unknown, maxLines: number): unknown {
  const r = response as OverduePOsResponse;
  if (!r || !Array.isArray(r.lines)) return response;
  const total = r.lines.length;
  return {
    ...r,
    lines: r.lines.slice(0, maxLines),
    linesReturned: Math.min(total, maxLines),
    linesTotal: total,
    linesTruncated: total > maxLines,
    linesOrder: "most overdue first",
  };
}

interface ShopReleaseRow {
  importStatus?: string;
  issuedDate?: string;
  project?: string;
  releaseNo?: string;
  [key: string]: unknown;
}

interface ShopReleasesResponse {
  releases?: ShopReleaseRow[];
  [key: string]: unknown;
}

/** Releases that still need attention come first, so truncation never hides the unprocessed ones. */
const IMPORT_STATUS_ORDER: Record<string, number> = {
  "Not imported": 0,
  "Partly imported": 1,
  Unknown: 2,
  Imported: 3,
};

export function capShopReleases(response: unknown, maxReleases: number): unknown {
  const r = response as ShopReleasesResponse;
  if (!r || !Array.isArray(r.releases)) return response;
  const total = r.releases.length;
  const sorted = [...r.releases].sort(
    (a, b) =>
      (IMPORT_STATUS_ORDER[a.importStatus ?? ""] ?? 9) - (IMPORT_STATUS_ORDER[b.importStatus ?? ""] ?? 9) ||
      (a.issuedDate ?? "").localeCompare(b.issuedDate ?? "") ||
      (a.project ?? "").localeCompare(b.project ?? "") ||
      (a.releaseNo ?? "").localeCompare(b.releaseNo ?? ""),
  );
  return {
    ...r,
    releases: sorted.slice(0, maxReleases),
    releasesReturned: Math.min(total, maxReleases),
    releasesTotal: total,
    releasesTruncated: total > maxReleases,
    releasesOrder: "not imported first, then partly imported, then imported; oldest issue date first within each",
  };
}

interface MaterialWorkOrder {
  outstandingPOs?: unknown[] | null;
  [key: string]: unknown;
}

interface MaterialAvailabilityResponse {
  waitingOnMaterial?: MaterialWorkOrder[];
  readyToProcess?: MaterialWorkOrder[];
  [key: string]: unknown;
}

export function capMaterialPOLines(response: unknown, maxPOLinesPerWorkOrder: number): unknown {
  const r = response as MaterialAvailabilityResponse;
  if (!r || typeof r !== "object") return response;

  const cap = (list: MaterialWorkOrder[] | undefined) =>
    list?.map((wo) => {
      if (!Array.isArray(wo.outstandingPOs)) return wo;
      const total = wo.outstandingPOs.length;
      return {
        ...wo,
        outstandingPOs: wo.outstandingPOs.slice(0, maxPOLinesPerWorkOrder),
        outstandingPOLineCount: total,
        outstandingPOLinesTruncated: total > maxPOLinesPerWorkOrder,
      };
    });

  return {
    ...r,
    ...(r.waitingOnMaterial ? { waitingOnMaterial: cap(r.waitingOnMaterial) } : {}),
    ...(r.readyToProcess ? { readyToProcess: cap(r.readyToProcess) } : {}),
  };
}
