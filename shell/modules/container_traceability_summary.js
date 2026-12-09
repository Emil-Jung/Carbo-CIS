/* Traceability Location Sheet — producers & farm GPS per container (page 2 of container documentation). */
(function () {
  "use strict";
  var CIS = (window.CIS = window.CIS || {});

  function esc(s) {
    if (s == null) return "";
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function firstContainerFromPack(pack) {
    var list = (pack && pack.containers) || [];
    return list.length ? list[0] : null;
  }

  function formatCoord(v) {
    if (v === "" || v == null || v === undefined) return "";
    var n = Number(v);
    if (isNaN(n)) return String(v).trim();
    return String(Math.round(n * 1e6) / 1e6);
  }

  function producerGpsPair(p) {
    if (p.gps_latitude != null && p.gps_longitude != null) {
      return { lat: formatCoord(p.gps_latitude), lon: formatCoord(p.gps_longitude) };
    }
    var raw = String(p.gps_coordinates || "").trim();
    if (!raw) return { lat: "", lon: "" };
    var parts = raw.split(",").map(function (x) {
      return x.trim();
    });
    if (parts.length >= 2) {
      return { lat: formatCoord(parts[0]), lon: formatCoord(parts[1]) };
    }
    return { lat: formatCoord(raw), lon: "" };
  }

  function sortProducers(producers) {
    return (producers || []).slice().sort(function (a, b) {
      var sa = String(a.supplier_name || "");
      var sb = String(b.supplier_name || "");
      if (sa !== sb) return sa.localeCompare(sb);
      return String(a.farm_display || "").localeCompare(String(b.farm_display || ""));
    });
  }

  function sheetStyles() {
    return (
      "@page td-landscape{size:A4 landscape;margin:10mm 12mm}" +
      "body.td-trace-loc-doc,section.td-trace-loc-page{page:td-landscape}" +
      "body{font-family:Calibri,Arial,Helvetica,sans-serif;font-size:10pt;color:#000;margin:0;padding:0}" +
      "body.td-trace-loc-doc,section.td-trace-loc-page{box-sizing:border-box;width:100%;max-width:275mm;margin:0 auto}" +
      ".els-page{width:100%;max-width:275mm;margin:0 auto;padding:2mm 0;box-sizing:border-box}" +
      "table.els-sheet{width:100%;border-collapse:collapse;table-layout:fixed}" +
      "table.els-sheet td,table.els-sheet th{border:1px solid #000;padding:4px 6px;vertical-align:top;font-size:9.5pt;line-height:1.35}" +
      "table.els-sheet th{font-weight:700;text-align:center;background:#fff;font-size:9pt;padding:4px 5px}" +
      "colgroup .els-col-lbl{width:8%}" +
      "colgroup .els-col-ref{width:13%}" +
      "colgroup .els-col-supplier{width:25%}" +
      "colgroup .els-col-farm{width:25%}" +
      "colgroup .els-col-lat{width:14%}" +
      "colgroup .els-col-lon{width:15%}" +
      "td.els-lbl{font-weight:700;font-size:8pt;line-height:1.25}" +
      "td.els-ref{font-size:8.5pt;word-wrap:break-word;overflow-wrap:break-word}" +
      "td.els-supplier,td.els-farm{word-wrap:break-word;overflow-wrap:break-word;hyphens:auto}" +
      "td.els-num{text-align:right;font-variant-numeric:tabular-nums;font-size:9pt;white-space:nowrap;padding-left:6px;padding-right:8px;overflow:visible}" +
      ".els-foot{margin-top:10px;font-size:8.5pt;color:#444;line-height:1.4}" +
      ".els-warn{color:#8a4b00}" +
      "h1.td-tls-title{font-size:12pt;font-weight:700;text-align:center;margin:0 0 8px;letter-spacing:0.04em;}" +
      "p.td-tls-intro{margin:0 0 12px;font-size:9pt;line-height:1.45;color:#222;}" +
      "h2.td-tls-section-title{font-size:10pt;font-weight:700;margin:12px 0 6px;letter-spacing:0.02em;}" +
      "p.td-tls-section-desc{margin:0 0 8px;font-size:9pt;line-height:1.4;color:#333;}" +
      "p.td-tls-placeholder{margin:0 0 8px;font-size:9pt;line-height:1.35;color:#555;font-style:italic;}" +
      "ol.td-tls-geojson-list{margin:0 0 12px 1.35em;padding:0;font-size:9.5pt;line-height:1.45;}" +
      "ol.td-tls-geojson-list li{margin:0 0 4px;}"
    );
  }

  function traceabilityLocationIntroHtml() {
    return (
      '<p class="td-tls-intro">' +
      "This page accompanies the container load sheet. " +
      "<strong>Section 1</strong> lists the farm location (GPS point) for each supplier and farm " +
      "represented in this container. " +
      "<strong>Section 2</strong> lists GeoJSON <em>filenames</em> for harvest polygons associated with " +
      "farms in this shipment (files are supplied on request — not attached to this printout). " +
      "Intended to support EU due diligence (EUDR, supply chain linkage, legality, supplier identification, " +
      "record retention) and UK due diligence (UKTR requirements, supply chain information sharing)." +
      "</p>"
    );
  }

  var GEOJSON_REQUEST_EMAIL = "fsc@carbonamibia.com.na";

  function renderGeoJsonSection(pack) {
    var info = (pack && pack.geojson_shipment_files) || {};
    var files = info.filenames || [];
    var email = String(info.request_email || GEOJSON_REQUEST_EMAIL).trim() || GEOJSON_REQUEST_EMAIL;
    var html =
      '<h2 class="td-tls-section-title">2. Harvest polygons (GeoJSON)</h2>' +
      '<p class="td-tls-section-desc">' +
      "GeoJSON files of the associated harvesting area / polygons of farms listed in this shipment are:" +
      "</p>";
    if (!info.library_configured) {
      html +=
        '<p class="td-tls-placeholder">' +
        esc(
          "GeoJSON filenames could not be matched automatically (library not configured on server). " +
            "Use section 1 farm names when requesting files."
        ) +
        "</p>";
    } else if (!files.length) {
      html +=
        '<p class="td-tls-placeholder">' +
        esc("No matching GeoJSON filenames were found for farms in this container.") +
        "</p>";
    } else {
      html += '<ol class="td-tls-geojson-list">';
      files.forEach(function (fn) {
        html += "<li>" + esc(fn) + "</li>";
      });
      html += "</ol>";
    }
    var unmatched = info.unmatched_farms || [];
    if (unmatched.length && info.library_configured) {
      html +=
        '<p class="td-tls-placeholder els-warn">' +
        esc(
          "No GeoJSON file matched: " +
            unmatched
              .map(function (u) {
                return u.farm_display || "?";
              })
              .join("; ")
        ) +
        "</p>";
    }
    html +=
      '<p class="td-tls-section-desc">' +
      "Please send request for these files to " +
      esc(email) +
      "</p>";
    return html;
  }

  function locationSheetContext(pack) {
    var cont = firstContainerFromPack(pack);
    if (!cont) {
      throw new Error("Traceability pack did not return a container.");
    }
    var manifest = cont.manifest || {};
    var header = manifest.header || {};
    var containerNumber = String(
      header.container_number || cont.container_number || ""
    ).trim();
    var carrierSealNumber = String(
      header.carrier_seal_number || cont.carrier_seal_number || ""
    ).trim();
    var fclNumber = String(header.fcl_number || cont.fcl_number || "").trim();
    var producers = sortProducers(cont.producers || []);
    return {
      containerNumber: containerNumber,
      carrierSealNumber: carrierSealNumber,
      fclNumber: fclNumber,
      producers: producers,
    };
  }

  function renderLocationSheetTable(ctx) {
    var producers = ctx.producers;
    var html =
      '<table class="els-sheet">' +
      "<colgroup>" +
      '<col class="els-col-lbl"/>' +
      '<col class="els-col-ref"/>' +
      '<col class="els-col-supplier"/>' +
      '<col class="els-col-farm"/>' +
      '<col class="els-col-lat"/>' +
      '<col class="els-col-lon"/>' +
      "</colgroup>" +
      "<tr>" +
      '<td class="els-lbl"></td><td class="els-ref"></td>' +
      "<th>SUPPLIER</th><th>FARM (name &amp; nr)</th>" +
      "<th>LAT</th><th>LON</th>" +
      "</tr>";

    if (!producers.length) {
      html +=
        "<tr>" +
        '<td class="els-lbl">Container</td>' +
        '<td class="els-ref">' +
        esc(ctx.containerNumber) +
        "</td>" +
        '<td colspan="4">No producers resolved — container may have no loaded bags or missing intake links.</td>' +
        "</tr>";
    } else {
      producers.forEach(function (p, idx) {
        var gps = producerGpsPair(p);
        html +=
          "<tr>" +
          '<td class="els-lbl">' +
          (idx === 0 ? "Container" : "&nbsp;") +
          "</td>" +
          '<td class="els-ref">' +
          (idx === 0 ? esc(ctx.containerNumber) : "&nbsp;") +
          "</td>" +
          '<td class="els-supplier">' +
          esc(p.supplier_name || "—") +
          '</td><td class="els-farm">' +
          esc(p.farm_display || "—") +
          '</td><td class="els-num">' +
          esc(gps.lat || "—") +
          '</td><td class="els-num">' +
          esc(gps.lon || "—") +
          "</td></tr>";
      });
    }

    html +=
      "<tr>" +
      '<td class="els-lbl">Carrier Seal</td>' +
      '<td class="els-ref">' +
      esc(ctx.carrierSealNumber || "—") +
      "</td>" +
      "<td></td><td></td><td></td><td></td>" +
      "</tr></table>";
    return html;
  }

  function missingGpsNotes(producers) {
    var notes = [];
    producers.forEach(function (p) {
      var gps = producerGpsPair(p);
      if (!gps.lat || !gps.lon) {
        notes.push(
          (p.supplier_name || "Producer") +
            " / " +
            (p.farm_display || "farm") +
            ": GPS not on file"
        );
      }
    });
    return notes;
  }

  function traceabilityLocationFootHtml(ctx) {
    var notes = missingGpsNotes(ctx.producers);
    var foot =
      "Section 1: farm GPS points from the Producers register (manifest-linked farms in this container).";
    if (notes.length) {
      foot +=
        ' <span class="els-warn">Missing GPS: ' + esc(notes.join("; ")) + ".</span>";
    }
    return foot;
  }

  function traceabilityLocationSheetExtraStyles() {
    return (
      "h1.td-tls-title{font-size:12pt;font-weight:700;text-align:center;margin:0 0 10px;letter-spacing:0.04em;}" +
      ".td-trace-loc-page{page:td-landscape;page-break-before:always;page-break-after:auto;box-sizing:border-box;width:100%;max-width:275mm;margin:0 auto;}" +
      ".cm-doc-bundle .cm-sheet-page{page-break-after:always;}" +
      ".cm-doc-bundle .cm-sheet-page:last-of-type{page-break-after:always;}" +
      "@media print{section.td-trace-loc-page,body.td-trace-loc-doc{page:td-landscape}}"
    );
  }

  CIS.buildTraceabilityLocationSheetBodyHtml = function (pack) {
    var ctx = locationSheetContext(pack);
    return (
      traceabilityLocationIntroHtml() +
      '<div class="els-page">' +
      '<h2 class="td-tls-section-title">1. Farm locations</h2>' +
      renderLocationSheetTable(ctx) +
      renderGeoJsonSection(pack) +
      '<p class="els-foot">' +
      traceabilityLocationFootHtml(ctx) +
      "</p></div>"
    );
  };

  CIS.buildCombinedContainerDocumentationHtml = function (manifest, pack, variant, printOpts) {
    if (!CIS.buildContainerManifestDocumentParts || !CIS.wrapPrintHtmlDocument) {
      throw new Error("Container manifest module not loaded.");
    }
    var manifestParts = CIS.buildContainerManifestDocumentParts(manifest, variant, printOpts);
    var locBody = CIS.buildTraceabilityLocationSheetBodyHtml(pack);
    var styles =
      manifestParts.styles + sheetStyles() + traceabilityLocationSheetExtraStyles();
    var body =
      '<div class="cm-doc-bundle">' +
      manifestParts.bodyHtml +
      "</div>" +
      '<section class="td-trace-loc-page">' +
      '<h1 class="td-tls-title">TRACEABILITY LOCATION SHEET</h1>' +
      locBody +
      "</section>";
    var title = manifestParts.title + " — Traceability";
    return CIS.wrapPrintHtmlDocument(title, styles, body);
  };

  CIS.containerDocumentationPdfFilename = function (manifest) {
    var num = ((manifest && manifest.header && manifest.header.container_number) || "container")
      .replace(/[^\w.-]+/g, "_")
      .slice(0, 40);
    return "Container_Traceability_" + num + ".pdf";
  };

  CIS.buildEudrAccompanyingLocationSheetHtml = function (pack) {
    var body =
      '<section class="td-trace-loc-page">' +
      '<h1 class="td-tls-title">TRACEABILITY LOCATION SHEET</h1>' +
      CIS.buildTraceabilityLocationSheetBodyHtml(pack) +
      "</section>";
    return (
      "<!DOCTYPE html><html><head><meta charset=\"utf-8\"/>" +
      "<title>Traceability Location Sheet</title>" +
      "<style>" +
      sheetStyles() +
      traceabilityLocationSheetExtraStyles() +
      "</style></head><body class=\"td-trace-loc-doc\">" +
      body +
      "</body></html>"
    );
  };

  CIS.buildEudrAccompanyingLocationSheetCsv = function (pack) {
    var ctx = locationSheetContext(pack);
    function q(s) {
      var t = String(s == null ? "" : s);
      if (/[",\n]/.test(t)) return '"' + t.replace(/"/g, '""') + '"';
      return t;
    }
    var lines = [
      ",,SUPPLIER NAME,FARM NAME & NR,LATITUDE,LONGITUDE",
    ];
    if (!ctx.producers.length) {
      lines.push(
        q("Container") +
          "," +
          q(ctx.containerNumber) +
          ",,,,"
      );
    } else {
      ctx.producers.forEach(function (p, idx) {
        var gps = producerGpsPair(p);
        lines.push(
          q(idx === 0 ? "Container" : "") +
            "," +
            q(idx === 0 ? ctx.containerNumber : "") +
            "," +
            q(p.supplier_name) +
            "," +
            q(p.farm_display) +
            "," +
            q(gps.lat) +
            "," +
            q(gps.lon)
        );
      });
    }
    lines.push(q("Carrier Seal") + "," + q(ctx.carrierSealNumber));
    var geo = (pack && pack.geojson_shipment_files) || {};
    var geoFiles = geo.filenames || [];
    var geoEmail = String(geo.request_email || GEOJSON_REQUEST_EMAIL).trim() || GEOJSON_REQUEST_EMAIL;
    lines.push("");
    lines.push(
      q(
        "GeoJSON files of the associated harvesting area / polygons of farms listed in this shipment are:"
      )
    );
    if (!geoFiles.length) {
      lines.push(q("(No filenames matched on server)"));
    } else {
      geoFiles.forEach(function (fn, idx) {
        lines.push(q(String(idx + 1) + ". " + fn));
      });
    }
    lines.push(q("Please send request for these files to " + geoEmail));
    return lines.join("\r\n");
  };

  function locationSheetFileRef(pack) {
    var cont = firstContainerFromPack(pack);
    return ((cont && (cont.container_number || cont.fcl_number)) || "container")
      .replace(/[^\w\-]+/g, "_")
      .slice(0, 48);
  }

  CIS.traceabilityLocationSheetPdfFilename = function (pack) {
    return "Traceability_Location_Sheet_" + locationSheetFileRef(pack) + ".pdf";
  };

  CIS.traceabilityLocationSheetCsvFilename = function (pack) {
    return "Traceability_Location_Sheet_" + locationSheetFileRef(pack) + ".csv";
  };

  CIS.eudrLocationSheetPdfFilename = CIS.traceabilityLocationSheetPdfFilename;
  CIS.eudrLocationSheetCsvFilename = CIS.traceabilityLocationSheetCsvFilename;

  CIS.fetchContainerTraceabilityPack = async function (api, containerId) {
    if (!containerId) throw new Error("Choose a container first.");
    if (!api || typeof api.traceability !== "function") {
      throw new Error("Traceability API is not available.");
    }
    return await api.traceability("/containers/eudr-documentation-pack", {
      method: "POST",
      body: { container_ids: [containerId] },
    });
  };

  CIS.showEudrAccompanyingLocationSheetPreview = async function (api, containerId, printOpts) {
    if (!CIS.showHtmlDocumentPreview) {
      throw new Error("Document output module not loaded.");
    }
    var pack = await CIS.fetchContainerTraceabilityPack(api, containerId);
    var ctx = locationSheetContext(pack);
    var label = ctx.containerNumber || "Container";
    var frozenPack = pack;
    return CIS.showHtmlDocumentPreview({
      title: "Preview — Traceability Location Sheet · " + label,
      frameClassName: "a4-print-preview-overlay__frame cm-container-sheet-preview-frame",
      pdfFilename: CIS.traceabilityLocationSheetPdfFilename(frozenPack),
      autoPrintAfterLoad: !!(printOpts && printOpts.autoPrint),
      getHtml: function () {
        return CIS.buildEudrAccompanyingLocationSheetHtml(frozenPack);
      },
      downloadPdf: function () {
        return CIS.downloadHtmlDocumentPdf(
          CIS.buildEudrAccompanyingLocationSheetHtml(frozenPack),
          CIS.traceabilityLocationSheetPdfFilename(frozenPack)
        );
      },
    });
  };

  CIS.downloadTraceabilityLocationSheetCsv = async function (api, containerId) {
    var pack = await CIS.fetchContainerTraceabilityPack(api, containerId);
    var csv = CIS.buildEudrAccompanyingLocationSheetCsv(pack);
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    var name = CIS.traceabilityLocationSheetCsvFilename(pack);
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  /* Legacy aliases */
  CIS.buildContainerTraceabilitySummaryHtml = CIS.buildEudrAccompanyingLocationSheetHtml;
  CIS.containerTraceabilitySummaryPdfFilename = CIS.traceabilityLocationSheetPdfFilename;
  CIS.showContainerTraceabilitySummaryPreview = CIS.showEudrAccompanyingLocationSheetPreview;
  CIS.downloadEudrAccompanyingLocationSheetCsv = CIS.downloadTraceabilityLocationSheetCsv;
})();
