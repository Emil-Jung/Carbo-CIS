/* Container load sheet — operational print layout (Traceability Documentation). */
(function () {
  "use strict";
  var CIS = (window.CIS = window.CIS || {});

  /** Max loaded lines per A4 page — two columns, fill left then right (25 + 25). */
  var ENTRIES_PER_PAGE = 50;
  var ROWS_PER_COLUMN = 25;
  /** Blank ITEMS rows on the last page only (manual corrections at the yard). */
  var MANUAL_CORRECTION_ROWS = 4;

  function esc(s) {
    if (s == null) return "";
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtDate(iso) {
    if (!iso) return "";
    try {
      var p = String(iso).split("-");
      if (p.length === 3) return p[2] + "-" + p[1] + "-" + p[0];
      var d = new Date(iso);
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        });
      }
    } catch (e) { /* ignore */ }
    return String(iso);
  }

  function sheetBookingContainerRef(header) {
    return ((header && header.container_number) || "").trim();
  }

  function sheetFclOnly(header) {
    return ((header && header.fcl_number) || "").trim();
  }

  /** Match booking/FCL refs across spacing and punctuation (all container sheets). */
  function physicalContainerMatchKey(raw) {
    return String(raw || "")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
  }

  function manifestProductCodeBySerial(manifest) {
    var map = Object.create(null);
    var lines = (manifest && manifest.lines) || [];
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      var id = String(ln.bag_identifier || "").trim();
      var pc = String(ln.product_code || "").trim();
      if (id && pc) map[id] = pc;
    }
    return map;
  }

  function enrichSheetRowsWithManifestProductCodes(rows, manifest) {
    var bySerial = manifestProductCodeBySerial(manifest);
    if (!rows.length || !Object.keys(bySerial).length) return rows;
    return rows.map(function (row) {
      var serial = String((row && (row.serial || row.bag_identifier)) || "").trim();
      if (!serial || String(row.product_code || "").trim()) return row;
      var pc = bySerial[serial];
      return pc ? Object.assign({}, row, { product_code: pc }) : row;
    });
  }

  function sheetBagMatchKeys(header) {
    var keys = [];
    var container = sheetBookingContainerRef(header);
    var fcl = sheetFclOnly(header);
    if (container) keys.push(container);
    if (fcl && keys.indexOf(fcl) === -1) keys.push(fcl);
    return keys;
  }

  function sheetPreviewLabel(header) {
    var container = sheetBookingContainerRef(header);
    var fcl = sheetFclOnly(header);
    if (container && fcl) return container + " · FCL " + fcl;
    return container || fcl || "Container";
  }

  function windhoekDateIsoFromInstant(iso) {
    if (!iso) return "";
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return "";
      return d.toLocaleDateString("en-CA", { timeZone: "Africa/Windhoek" });
    } catch (e) {
      return "";
    }
  }

  /** Loading day from yard scans — first in-container bag timestamp (Windhoek). */
  function sheetLoadingDateIso(manifest) {
    var h = (manifest && manifest.header) || {};
    if (h.session_loading_date) {
      return String(h.session_loading_date).slice(0, 10);
    }
    var rows = (manifest && manifest._sheet_loading_rows) || [];
    var earliest = "";
    rows.forEach(function (row) {
      var stamp = row.status_changed_at || row.recorded_at || "";
      if (!stamp) return;
      if (!earliest || String(stamp) < earliest) earliest = String(stamp);
    });
    if (earliest) return windhoekDateIsoFromInstant(earliest);
    if (h.first_loaded_at) return windhoekDateIsoFromInstant(h.first_loaded_at);
    return "";
  }

  /** Container Load Sheet only — LF2.5 → DOM2.5 display; underlying keys unchanged. */
  function sheetProductDisplay(header) {
    var h = header || {};
    var key = String(h.product_key || "").trim();
    var label = String(h.product_label || "").trim();
    var keyU = key.toUpperCase();

    if (keyU === "LF2.5" || /\bLF2\.5\b/i.test(label)) {
      return "DOM2.5 — 2.5 kg retail bag";
    }
    if (keyU === "DOM2.5" || /\bDOM2\.5\b/i.test(label)) {
      if (/2\.5\s*kg/i.test(label)) return label.replace(/\bLF2\.5\b/gi, "DOM2.5");
      return "DOM2.5 — 2.5 kg retail bag";
    }
    if (label) {
      return label
        .replace(/^Pallet\s*[—–-]\s*/i, "")
        .replace(/\bLF2\.5\b/gi, "DOM2.5")
        .replace(/\bLe Fournaise\b/gi, "DOM2.5");
    }
    return key || "";
  }

  /** Match Bags Status → Into container drill sort (see bags_status.js). */
  function sheetBagSortKey(row) {
    if (!row) return "";
    return String(row.status_changed_at || row.recorded_at || "");
  }

  function sortSheetBagRows(rows) {
    var list = (rows || []).slice();
    if (window.CIS_BS_DRILL_SORT_NEWEST_FIRST === true) {
      list.sort(function (a, b) {
        var da = sheetBagSortKey(a);
        var db = sheetBagSortKey(b);
        if (da !== db) return db.localeCompare(da);
        return String(b.serial || "").localeCompare(String(a.serial || ""));
      });
    } else {
      list.sort(function (a, b) {
        var da = sheetBagSortKey(a);
        var db = sheetBagSortKey(b);
        if (da !== db) return String(da).localeCompare(String(db));
        return String(a.serial || "").localeCompare(String(b.serial || ""));
      });
    }
    return list;
  }

  function normalizeLoadingWeight(w) {
    if (w == null || w === "" || isNaN(Number(w))) return "";
    return Math.round(Number(w));
  }

  function sheetItemsCellLabel(entry) {
    var serial = String((entry && entry.bag_serial) || "").trim();
    if (!serial) return "";
    var code = String((entry && entry.product_code) || "").trim();
    return code ? serial + " " + code : serial;
  }

  function bagRowToLoadingEntry(row) {
    var serial = String((row && (row.serial || row.bag_identifier)) || "").trim();
    if (!serial || /^unknown producer/i.test(serial)) return null;
    var productCode = String((row && row.product_code) || "").trim();
    return {
      bag_serial: serial,
      product_code: productCode || undefined,
      weight_kg: normalizeLoadingWeight(
        row.net_weight_kg != null ? row.net_weight_kg : row.weight_kg
      ),
    };
  }

  function loadingEntriesFromManifestLines(manifest) {
    var lines = (manifest && manifest.lines) || [];
    return lines
      .map(function (ln) {
        return bagRowToLoadingEntry({
          serial: ln.bag_identifier,
          net_weight_kg: ln.weight_kg,
          product_code: ln.product_code,
        });
      })
      .filter(Boolean);
  }

  /** Same bag list as Bags Status → In Container (drill rows), attached on manifest by prepare step. */
  function loadingEntriesFromManifest(manifest) {
    var rows = (manifest && manifest._sheet_loading_rows) || [];
    if (rows.length) {
      return sortSheetBagRows(rows)
        .map(bagRowToLoadingEntry)
        .filter(Boolean);
    }
    return loadingEntriesFromManifestLines(manifest);
  }

  /**
   * Bags Status drill API — one section per container, rows[].serial + net_weight_kg.
   * @param {object} api CIS ctx.api with traceability()
   */
  CIS.fetchInContainerBagRowsForSheet = async function (api, containerNumber) {
    var cn = String(containerNumber || "").trim();
    if (!cn) return [];
    if (!api || typeof api.traceability !== "function") {
      throw new Error("Traceability API is not available.");
    }
    var data = await api.traceability(
      "/reports/bags-status?drill=1&status=" + encodeURIComponent("in_container") + "&_=" + Date.now()
    );
    var sections = (data && data.event_sections) || [];
    var want = physicalContainerMatchKey(cn);
    for (var i = 0; i < sections.length; i++) {
      var sec = sections[i];
      var secRef = (sec.container_number || "").trim();
      if (secRef === cn || (want && physicalContainerMatchKey(secRef) === want)) {
        return sec.rows || [];
      }
    }
    return [];
  };

  /** Sheet lines = bags currently in_container for this container (Bags Status drill); manifest lines only if drill is empty. */
  CIS.prepareContainerSheetManifest = async function (api, manifest) {
    if (!manifest || !manifest.header) {
      throw new Error("No manifest data for container sheet.");
    }
    var h = manifest.header;
    var matchKeys = sheetBagMatchKeys(h);
    var rows = [];
    for (var ki = 0; ki < matchKeys.length && !rows.length; ki++) {
      rows = await CIS.fetchInContainerBagRowsForSheet(api, matchKeys[ki]);
    }
    if (!rows.length) {
      rows = loadingEntriesFromManifestLines(manifest).map(function (e) {
        return {
          serial: e.bag_serial,
          net_weight_kg: e.weight_kg,
          product_code: e.product_code,
        };
      });
    } else {
      rows = enrichSheetRowsWithManifestProductCodes(rows, manifest);
    }
    return Object.assign({}, manifest, { _sheet_loading_rows: rows });
  };

  function chunkPages(entries) {
    var pages = [];
    if (!entries.length) {
      pages.push([]);
      return pages;
    }
    for (var i = 0; i < entries.length; i += ENTRIES_PER_PAGE) {
      pages.push(entries.slice(i, i + ENTRIES_PER_PAGE));
    }
    return pages;
  }

  function splitHalves(pageEntries, isLastPage) {
    var items = pageEntries.slice(0, ENTRIES_PER_PAGE);
    var stream = items.slice();
    if (isLastPage) {
      for (var m = 0; m < MANUAL_CORRECTION_ROWS; m++) stream.push(null);
    }
    var n = stream.length;
    if (!n) {
      return { left: [], right: [], leftLen: 0, rowCount: 0 };
    }
    /** First column runs to the bottom (25 rows) before the second column starts. */
    var leftLen = Math.min(ROWS_PER_COLUMN, n);
    var rightCap = isLastPage ? ROWS_PER_COLUMN + MANUAL_CORRECTION_ROWS : ROWS_PER_COLUMN;
    var left = stream.slice(0, leftLen);
    var right = stream.slice(leftLen, leftLen + rightCap);
    var rowCount = Math.max(left.length, right.length);
    while (left.length < rowCount) left.push(null);
    while (right.length < rowCount) right.push(null);
    return { left: left, right: right, leftLen: leftLen, rowCount: rowCount };
  }

  function renderLoadColumn(rows, startNr) {
    var nr0 = startNr || 1;
    var html =
      '<table class="cm-load"><thead><tr><th class="cm-nr">NR</th><th>ITEMS</th><th class="cm-w">WEIGHT</th></tr></thead><tbody>';
    for (var i = 0; i < rows.length; i++) {
      var ln = rows[i];
      var nr = nr0 + i;
      var supplierCell = "&nbsp;";
      var weightCell = "&nbsp;";
      if (ln) {
        if (ln.bag_serial) supplierCell = esc(sheetItemsCellLabel(ln));
        if (ln.weight_kg !== "" && ln.weight_kg != null) {
          weightCell = esc(String(ln.weight_kg));
        }
      }
      html +=
        "<tr><td class=\"cm-nr\">" +
        nr +
        "</td><td class=\"cm-supplier\">" +
        supplierCell +
        "</td><td class=\"cm-w\">" +
        weightCell +
        "</td></tr>";
    }
    html += "</tbody></table>";
    return html;
  }

  function renderTotalsBlock(totals) {
    return (
      '<table class="cm-totals" aria-label="Summary totals">' +
      "<tr>" +
      '<td class="cm-total-lbl">QTY BAGS</td>' +
      '<td class="cm-total-val">' +
      (totals.qty_bags ? esc(totals.qty_bags) : "&nbsp;") +
      "</td></tr>" +
      "<tr>" +
      '<td class="cm-total-lbl">TOTAL</td>' +
      '<td class="cm-total-val">' +
      (totals.qty_total ? esc(totals.qty_total) : "&nbsp;") +
      "</td></tr>" +
      "<tr>" +
      '<td class="cm-total-lbl">WEIGHT LOADED</td>' +
      '<td class="cm-total-val">' +
      (totals.weight_loaded ? esc(totals.weight_loaded) : "&nbsp;") +
      "</td></tr>" +
      "<tr>" +
      '<td class="cm-total-lbl">TOTAL</td>' +
      '<td class="cm-total-val">' +
      (totals.weight_gross_total ? esc(totals.weight_gross_total) : "&nbsp;") +
      "</td></tr></table>"
    );
  }

  function computeTotals(manifest, entries) {
    var sum = (manifest && manifest.summary) || {};
    var h = (manifest && manifest.header) || {};
    var tareRaw = sum.tare_kg != null && sum.tare_kg !== "" ? sum.tare_kg : h.tare_kg;
    var tare = tareRaw;
    var hasTare = tare != null && tare !== "" && !isNaN(Number(tare));

    var weightLoaded = "";
    if (entries.length) {
      var wSum = 0;
      var any = false;
      entries.forEach(function (e) {
        if (e.weight_kg !== "" && e.weight_kg != null && !isNaN(Number(e.weight_kg))) {
          wSum += Number(e.weight_kg);
          any = true;
        }
      });
      if (any) weightLoaded = String(Math.round(wSum));
    } else if (entries.length === 0 && (manifest.lines || []).length === 0) {
      weightLoaded =
        sum.weight_loaded_kg != null && sum.weight_loaded_kg !== ""
          ? String(sum.weight_loaded_kg)
          : "";
    }

    var qtyBags = "";
    if (entries.length) {
      qtyBags = String(entries.length);
    } else if (!(manifest.lines || []).length && !(manifest._sheet_loading_rows || []).length) {
      qtyBags =
        sum.qty_bags != null && sum.qty_bags !== "" ? String(sum.qty_bags) : "";
    }

    var grossTotal = "";
    if (weightLoaded !== "" && hasTare) {
      grossTotal = String(Math.round(Number(weightLoaded) + Number(tare)));
    }

    return {
      qty_bags: qtyBags,
      qty_total: "",
      weight_loaded: weightLoaded,
      weight_gross_total: grossTotal,
    };
  }

  function detailRow(label, value) {
    return (
      '<div class="cm-detail-row">' +
      '<span class="cm-detail-lbl">' +
      esc(label) +
      "</span>" +
      '<span class="cm-detail-val">' +
      (value ? esc(value) : "&nbsp;") +
      "</span></div>"
    );
  }

  function sheetStyles() {
    return (
      "@page cm-portrait{size:A4 portrait;margin:10mm;}" +
      "html,body{margin:0;padding:0;background:#fff;color:#000;}" +
      "body{font-family:Arial,Helvetica,sans-serif;font-size:10pt;line-height:1.25;}" +
      ".cm-sheet-page{box-sizing:border-box;width:100%;max-width:190mm;margin:0 auto;padding:0;page:cm-portrait;page-break-after:always;page-break-inside:avoid;}" +
      ".cm-sheet-page:last-child{page-break-after:auto;}" +
      "h1.cm-title{font-size:13pt;font-weight:700;text-align:center;margin:0 0 6px;letter-spacing:0.06em;}" +
      "h2.cm-cont{font-size:10pt;font-weight:700;text-align:center;margin:0 0 8px;}" +
      "table.cm-head{width:100%;border-collapse:collapse;margin-bottom:6px;table-layout:fixed;}" +
      "table.cm-head th,table.cm-head td{border:1px solid #000;padding:4px 6px;vertical-align:top;font-size:9pt;line-height:1.3;word-wrap:break-word;overflow-wrap:break-word;}" +
      "table.cm-head th{font-weight:700;text-align:left;background:#fff;width:33.33%;}" +
      "table.cm-head td{min-height:1.4em;}" +
      ".cm-details{border:1px solid #000;margin-bottom:6px;}" +
      ".cm-detail-row{display:flex;border-bottom:1px solid #000;min-height:24px;align-items:flex-start;}" +
      ".cm-detail-row:last-child{border-bottom:0;}" +
      ".cm-detail-lbl{flex:0 0 32%;font-weight:700;font-size:9pt;padding:4px 6px;border-right:1px solid #000;line-height:1.3;}" +
      ".cm-detail-val{flex:1;padding:4px 6px;font-size:9pt;min-height:1.2em;line-height:1.3;word-wrap:break-word;overflow-wrap:break-word;}" +
      ".cm-main{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) 40mm;gap:5px;align-items:stretch;}" +
      "table.cm-load{width:100%;border-collapse:collapse;table-layout:fixed;border:1px solid #000;height:100%;}" +
      "table.cm-load th,table.cm-load td{border:1px solid #000;padding:3px 4px;vertical-align:top;font-size:8.5pt;line-height:1.3;}" +
      "table.cm-load th{font-weight:700;text-align:center;background:#fff;padding:4px 4px;}" +
      "table.cm-load td.cm-nr,table.cm-load th.cm-nr{width:7mm;text-align:center;white-space:nowrap;}" +
      "table.cm-load td.cm-w,table.cm-load th.cm-w{width:11mm;text-align:right;padding-right:4px;white-space:nowrap;}" +
      "table.cm-load td.cm-supplier{font-size:8pt;line-height:1.25;word-wrap:break-word;overflow-wrap:break-word;padding:3px 4px;}" +
      ".cm-side{font-size:8pt;align-self:start;}" +
      ".cm-side-title{font-weight:700;text-align:center;margin:0 0 4px;font-size:8pt;letter-spacing:0.03em;}" +
      "table.cm-totals{width:100%;border-collapse:collapse;margin-top:0;border:1px solid #000;table-layout:fixed;}" +
      "table.cm-totals td{border:1px solid #000;padding:4px 5px;vertical-align:middle;line-height:1.25;}" +
      "table.cm-totals td.cm-total-lbl{font-weight:700;width:58%;font-size:6.5pt;white-space:normal;word-wrap:break-word;padding:4px 5px;}" +
      "table.cm-totals td.cm-total-val{text-align:right;width:42%;font-size:7pt;white-space:nowrap;padding:4px 6px;}" +
      ".cm-eudr{margin:8px 0;padding:6px;border:1px dashed #666;font-size:9pt;}" +
      "@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}}"
    );
  }

  function renderSheetPage(manifest, variant, printOpts, pageEntries, pageIndex, pageCount, totals) {
    var opts = printOpts || {};
    var h = manifest.header || {};
    var loadDate = fmtDate(sheetLoadingDateIso(manifest));
    var bookingRef =
      opts.bookingRef != null && String(opts.bookingRef).trim() !== ""
        ? String(opts.bookingRef).trim()
        : h.booking_ref || "";
    var pageBase = pageIndex * ENTRIES_PER_PAGE;
    var isLastPage = pageIndex === pageCount - 1;
    var halves = splitHalves(pageEntries, isLastPage);
    var continued = pageIndex > 0 ? " (continued)" : "";
    var leftStartNr = pageBase + 1;
    var rightStartNr = pageBase + halves.leftLen + 1;
    var eudrBlock =
      variant === "eudr" && pageIndex === 0
        ? '<div class="cm-eudr">EUDR manifest — extended fields and layout to be added.</div>'
        : "";

    var details =
      detailRow("CONTAINER", sheetBookingContainerRef(h)) +
      detailRow("CARRIER SEAL", h.carrier_seal_number || "") +
      detailRow("FCL", sheetFclOnly(h)) +
      detailRow("DELIVERY NOTE", h.delivery_note || "") +
      detailRow("SHIPPING LINE", h.transporter || "") +
      detailRow("SHIP", h.ship_name || "") +
      detailRow("BOOKING REF", bookingRef || "");

    var totalsBlock = pageIndex === pageCount - 1 ? renderTotalsBlock(totals) : "";

    return (
      '<section class="cm-sheet-page">' +
      '<h1 class="cm-title">CONTAINER LOAD SHEET' +
      (variant === "eudr" ? " (EUDR)" : "") +
      esc(continued) +
      "</h1>" +
      eudrBlock +
      (pageIndex === 0
        ? '<table class="cm-head"><tr><th>LOADING DATE</th><th>PRODUCT</th><th>CONSIGNEE</th></tr><tr><td>' +
          esc(loadDate) +
          "</td><td>" +
          esc(sheetProductDisplay(h)) +
          "</td><td>" +
          esc(h.ship_to || "") +
          "</td></tr></table>" +
          '<div class="cm-details">' +
          details +
          "</div>"
        : "") +
      '<div class="cm-main">' +
      renderLoadColumn(halves.left, leftStartNr) +
      renderLoadColumn(halves.right, rightStartNr) +
      '<div class="cm-side">' +
      totalsBlock +
      "</div></div></section>"
    );
  }

  function defaultPrintOpts(manifest) {
    var h = (manifest && manifest.header) || {};
    return {
      bookingRef: h.booking_ref || "",
    };
  }

  function buildManifestBodyHtml(manifest, variant, printOpts) {
    var entries = loadingEntriesFromManifest(manifest);
    var pages = chunkPages(entries);
    var totals = computeTotals(manifest, entries);
    var body = "";
    for (var p = 0; p < pages.length; p++) {
      body += renderSheetPage(manifest, variant, printOpts, pages[p], p, pages.length, totals);
    }
    return body;
  }

  function wrapPrintHtml(title, styles, bodyHtml) {
    return (
      "<!DOCTYPE html><html><head><meta charset=\"utf-8\"/><title>" +
      esc(title) +
      "</title><style>" +
      styles +
      "</style></head><body>" +
      bodyHtml +
      "</body></html>"
    );
  }

  function buildHtml(manifest, variant, printOpts) {
    var title = (manifest.header && manifest.header.container_number) || "Container";
    return wrapPrintHtml(
      title,
      sheetStyles(),
      buildManifestBodyHtml(manifest, variant, printOpts)
    );
  }

  CIS.buildContainerManifestHtml = buildHtml;
  CIS.wrapPrintHtmlDocument = wrapPrintHtml;
  CIS.buildContainerManifestDocumentParts = function (manifest, variant, printOpts) {
    var opts = Object.assign({}, defaultPrintOpts(manifest), printOpts || {});
    return {
      title: (manifest.header && manifest.header.container_number) || "Container",
      styles: sheetStyles(),
      bodyHtml: buildManifestBodyHtml(manifest, sheetVariantKey(variant), opts),
    };
  };
  CIS.containerSheetLoadingEntries = loadingEntriesFromManifest;
  CIS.containerSheetProductDisplay = sheetProductDisplay;
  CIS.containerSheetLoadingDateIso = sheetLoadingDateIso;

  function sheetVariantKey(variant) {
    return variant === "eudr" ? "eudr" : "general";
  }

  function sheetPdfFilename(manifest) {
    var num = ((manifest && manifest.header && manifest.header.container_number) || "container")
      .replace(/[^\w.-]+/g, "_")
      .slice(0, 40);
    return "ContainerSheet_" + num + ".pdf";
  }

  function sheetHtml(manifest, variant, printOpts) {
    var opts = Object.assign({}, defaultPrintOpts(manifest), printOpts || {});
    return buildHtml(manifest, sheetVariantKey(variant), opts);
  }

  CIS.downloadContainerSheetPdf = function (manifest, variant, printOpts) {
    if (!manifest || !manifest.header) {
      return Promise.reject(new Error("No manifest data to export."));
    }
    if (!CIS.downloadHtmlDocumentPdf) {
      return Promise.reject(new Error("Document output module not loaded."));
    }
    return CIS.downloadContainerSheetPdfFromHtml(
      sheetHtml(manifest, variant, printOpts),
      manifest
    );
  };

  CIS.downloadContainerSheetPdfFromHtml = function (html, manifest) {
    if (!html || !String(html).trim()) {
      return Promise.reject(new Error("No document content to export."));
    }
    if (!manifest || !manifest.header) {
      return Promise.reject(new Error("No manifest data to export."));
    }
    if (!CIS.downloadHtmlDocumentPdf) {
      return Promise.reject(new Error("Document output module not loaded."));
    }
    return CIS.downloadHtmlDocumentPdf(html, sheetPdfFilename(manifest));
  };

  CIS.showContainerSheetPreview = function (manifest, variant, printOpts) {
    if (!manifest || !manifest.header) {
      return Promise.reject(new Error("No manifest data to show."));
    }
    if (!CIS.showHtmlDocumentPreview) {
      return Promise.reject(new Error("Document output module not loaded."));
    }
    var frozenManifest = manifest;
    var opts = Object.assign({}, defaultPrintOpts(frozenManifest), printOpts || {});
    var traceabilityPack = opts.traceabilityPack || null;
    var h = frozenManifest.header || {};
    var lastRenderedHtml = "";
    var combinedDoc = !!(
      traceabilityPack &&
      CIS.buildCombinedContainerDocumentationHtml
    );

    var fields = document.createElement("div");
    fields.className = "cm-sheet-preview-fields";
    var bookingInput = document.createElement("input");
    bookingInput.type = "text";
    bookingInput.value = opts.bookingRef || "";
    bookingInput.placeholder = "Booking ref";
    bookingInput.autocomplete = "off";
    bookingInput.className = "cm-sheet-preview-booking";
    function addField(labelText, inputEl) {
      var lab = document.createElement("label");
      lab.className = "cm-sheet-preview-field";
      var span = document.createElement("span");
      span.className = "cm-sheet-preview-field-label";
      span.textContent = labelText;
      lab.appendChild(span);
      lab.appendChild(inputEl);
      fields.appendChild(lab);
    }
    addField("Booking ref", bookingInput);

    function currentOpts() {
      return {
        bookingRef: bookingInput.value.trim(),
      };
    }

    function buildCurrentHtml() {
      var runOpts = currentOpts();
      if (combinedDoc) {
        return CIS.buildCombinedContainerDocumentationHtml(
          frozenManifest,
          traceabilityPack,
          sheetVariantKey(variant),
          runOpts
        );
      }
      return sheetHtml(frozenManifest, sheetVariantKey(variant), runOpts);
    }

    function previewPdfFilename() {
      if (combinedDoc && CIS.containerDocumentationPdfFilename) {
        return CIS.containerDocumentationPdfFilename(frozenManifest);
      }
      return sheetPdfFilename(frozenManifest);
    }

    return CIS.showHtmlDocumentPreview({
      title: combinedDoc
        ? "Preview — Container documentation · " + sheetPreviewLabel(h)
        : "Preview — Container Load Sheet · " + sheetPreviewLabel(h),
      pdfFilename: previewPdfFilename(),
      closeLabel: "Back",
      printLabel: "Print",
      toolbar: fields,
      frameClassName: "a4-print-preview-overlay__frame cm-container-sheet-preview-frame",
      getHtml: function () {
        var html = buildCurrentHtml();
        if (!html || !String(html).trim()) {
          throw new Error("Container sheet is empty.");
        }
        lastRenderedHtml = html;
        return html;
      },
      downloadPdf: function () {
        var html = lastRenderedHtml || buildCurrentHtml();
        return CIS.downloadHtmlDocumentPdf(html, previewPdfFilename());
      },
      onMount: function (api) {
        var refreshTimer = null;
        function scheduleRefresh() {
          if (refreshTimer) clearTimeout(refreshTimer);
          refreshTimer = setTimeout(function () {
            api.refreshPreview().catch(function (e) {
              api.showErr(e.message || String(e));
            });
          }, 200);
        }
        bookingInput.addEventListener("input", scheduleRefresh);
        bookingInput.addEventListener("change", scheduleRefresh);
      },
    }).then(function () {
      return { closed: true };
    });
  };

  CIS.printContainerManifest = function (manifest, variant, printOpts) {
    return CIS.showContainerSheetPreview(manifest, variant, printOpts);
  };

  CIS.openContainerManifestPrintDialog = function (manifest, variant) {
    return CIS.showContainerSheetPreview(manifest, variant, defaultPrintOpts(manifest));
  };
})();
