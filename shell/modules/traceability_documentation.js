/* Traceability Documentation — load sheet, traceability summary, EUDR declaration. */
(function () {
  "use strict";
  var CIS = (window.CIS = window.CIS || {});
  CIS.modules = CIS.modules || [];

  var STATUS_LABEL = {
    booked: "Booked",
    loading: "Loading",
    full: "Full (loading closed)",
    dispatched: "Shipped",
    cancelled: "Cancelled",
  };

  function fmt(n) {
    if (n == null || isNaN(n)) return "—";
    return Number(n).toLocaleString();
  }

  async function render(container, ctx) {
    var ui = CIS.ui;
    var containers = [];
    var selectedContainerId = "";
    var sharedContainerListeners = [];

    container.className = "module-content td-doc-host";
    if (ctx.applyModuleFloatNavPadding) ctx.applyModuleFloatNavPadding(container);

    container.appendChild(
      ui.el("h2", { class: "module-title" }, ["Traceability Documentation"])
    );
    container.appendChild(
      ui.el("p", { class: "module-desc" }, [
        "Container paperwork and the EUDR due diligence statement. Pick a container once — the load manifest opens with the traceability location sheet as page 2.",
      ])
    );

    var introGrid = ui.el("div", { class: "td-doc-intro-grid", role: "list" });
    [
      {
        doc: "load",
        title: "1 — Container documentation (2 pages)",
        text:
          "Page 1: operational load sheet (bag IDs, weights). Page 2: Traceability Location Sheet — supplier, farm and GPS for due diligence (EU EUDR, UK requirements, geolocation and supply-chain linkage).",
      },
      {
        doc: "eudr",
        title: "2 — EUDR declaration (EU consignments)",
        text:
          "Due Diligence Statement (DDS) for EU shipments: uses the same container as document 1 (fields load automatically). Booking scope remains available for multi-FCL bookings.",
      },
    ].forEach(function (card) {
      var el = ui.el("div", {
        class: "td-doc-intro-card",
        "data-doc": card.doc,
        role: "listitem",
      });
      el.appendChild(ui.el("h4", {}, [card.title]));
      el.appendChild(ui.el("p", {}, [card.text]));
      introGrid.appendChild(el);
    });
    container.appendChild(introGrid);

    var statusEl = ui.el("p", { class: "muted td-doc-status" }, [""]);
    container.appendChild(statusEl);

    function setStatus(text, isError) {
      statusEl.textContent = text || "";
      statusEl.className = isError ? "error-box td-doc-status" : "muted td-doc-status";
    }

    var includeClosed = false;
    var toggleClosed = ui.el("button", { class: "btn btn-sm", type: "button" }, [
      "Include shipped and cancelled",
    ]);

    function visibleList() {
      if (includeClosed) return containers.slice();
      return containers.filter(function (c) {
        return c.status !== "dispatched" && c.status !== "cancelled";
      });
    }

    function selectedContainer() {
      return containers.find(function (x) {
        return x.id === selectedContainerId;
      });
    }

    var sharedSection = ui.el("section", { class: "td-doc-shared-picker" });
    sharedSection.appendChild(
      ui.el("h3", { class: "td-doc-shared-picker__title" }, ["Choose container"])
    );
    sharedSection.appendChild(
      ui.el("p", { class: "muted td-doc-shared-picker__hint" }, [
        "One choice for both documents: the two-page container PDF and the EU Due Diligence Statement (document 2) use this container and load its fields automatically.",
      ])
    );
    sharedSection.appendChild(toggleClosed);

    var containerSelect = ui.el("select", { class: "td-doc-select" });
    containerSelect.appendChild(ui.el("option", { value: "" }, ["Loading containers…"]));
    sharedSection.appendChild(
      ui.el("label", { class: "ct-field td-doc-field" }, [
        ui.el("span", { class: "ct-field-label" }, ["Container"]),
        containerSelect,
      ])
    );

    var containerPreview = ui.el("div", { class: "td-doc-preview muted" }, ["Choose a container."]);
    sharedSection.appendChild(containerPreview);
    toggleClosed.addEventListener("click", function () {
      includeClosed = !includeClosed;
      toggleClosed.textContent = includeClosed
        ? "Hide shipped and cancelled"
        : "Include shipped and cancelled";
      paintContainerSelect();
    });

    function paintContainerSelect() {
      var list = visibleList();
      var prev = containerSelect.value;
      containerSelect.innerHTML = "";
      if (!list.length) {
        containerSelect.appendChild(ui.el("option", { value: "" }, ["No containers in this view"]));
        selectedContainerId = "";
      } else {
        containerSelect.appendChild(ui.el("option", { value: "" }, ["Choose container…"]));
        list.forEach(function (c) {
          containerSelect.appendChild(
            ui.el("option", { value: c.id }, [
              c.container_number +
                " (" +
                (STATUS_LABEL[c.status] || c.status) +
                ", " +
                fmt(c.loaded_bags) +
                " loaded)",
            ])
          );
        });
        if (prev && list.some(function (c) { return c.id === prev; })) {
          containerSelect.value = prev;
        }
      }
      selectedContainerId = containerSelect.value;
      paintContainerPreview();
      syncDocButtons();
      notifySharedContainerChange();
    }

    function notifySharedContainerChange() {
      sharedContainerListeners.forEach(function (fn) {
        try {
          fn(selectedContainerId);
        } catch (e) {
          /* ignore listener errors */
        }
      });
    }

    function paintContainerPreview() {
      var c = selectedContainer();
      if (!c) {
        containerPreview.textContent = "Choose a container.";
        containerPreview.className = "td-doc-preview muted";
        return;
      }
      containerPreview.innerHTML = "";
      containerPreview.className = "td-doc-preview";
      containerPreview.appendChild(
        ui.el("p", {}, [
          ui.el("strong", {}, [c.container_number]),
          " · ",
          c.product_label || c.product_key || "—",
          " · ",
          STATUS_LABEL[c.status] || c.status,
        ])
      );
      containerPreview.appendChild(
        ui.el("p", { class: "muted" }, [
          fmt(c.loaded_bags),
          " bags loaded · Booking ",
          c.booking_ref || "—",
          c.ship_to ? " · To " + c.ship_to : "",
        ])
      );
    }

    containerSelect.addEventListener("change", function () {
      selectedContainerId = containerSelect.value;
      paintContainerPreview();
      syncDocButtons();
      setLoadSheetMsg("");
      notifySharedContainerChange();
    });

    function showBusyModal(title, initialMessage) {
      var backdrop = ui.el("div", {
        class: "modal-backdrop td-doc-busy-backdrop",
        role: "dialog",
        "aria-modal": "true",
        "aria-busy": "true",
      });
      var dialog = ui.el("div", { class: "modal td-doc-busy-dialog" });
      dialog.appendChild(ui.el("h3", { class: "cm-print-dialog-title td-doc-busy-title" }, [title]));
      var msgEl = ui.el("p", { class: "td-doc-busy-message" }, [initialMessage || "Please wait…"]);
      dialog.appendChild(msgEl);
      dialog.appendChild(
        ui.el("p", { class: "td-doc-busy-hint muted" }, [
          "The preview opens when loading finishes. Do not click the button again.",
        ])
      );
      backdrop.appendChild(dialog);
      document.body.appendChild(backdrop);
      return {
        setMessage: function (text) {
          msgEl.textContent = text || "";
        },
        close: function () {
          if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
        },
      };
    }

    /* —— Document 1: Container load sheet —— */
    var loadSheetCard = ui.el("section", {
      class: "td-doc-doc-card td-doc-doc-card--load",
      "aria-labelledby": "td-doc-load-title",
    });
    loadSheetCard.appendChild(
      ui.el("p", { class: "td-doc-doc-card__tag" }, ["Document 1 · Load + traceability"])
    );
    loadSheetCard.appendChild(
      ui.el("h3", { class: "td-doc-doc-card__title", id: "td-doc-load-title" }, [
        "Container documentation",
      ])
    );
    loadSheetCard.appendChild(
      ui.el("p", { class: "td-doc-doc-card__purpose" }, [
        "One PDF, two pages: container load sheet, then Traceability Location Sheet (producer / farm GPS). ",
        ui.el("strong", {}, ["Download CSV"]),
        " if you need the location table in Excel.",
      ])
    );
    var btnLoadSheet = ui.el("button", {
      class: "btn",
      type: "button",
      disabled: "disabled",
    }, ["Preview container documentation"]);
    var btnTraceCsv = ui.el("button", {
      class: "btn btn-sm td-doc-eudr-btn-secondary",
      type: "button",
      disabled: "disabled",
      id: "td-doc-location-sheet-csv",
    }, ["Download location CSV"]);
    var loadActions = ui.el("div", { class: "td-doc-sheet-actions" });
    loadActions.appendChild(btnLoadSheet);
    loadActions.appendChild(btnTraceCsv);
    loadSheetCard.appendChild(loadActions);
    var loadSheetMsg = ui.el("p", {
      class: "error-box td-doc-sheet-action-msg td-doc-action-error--hidden",
    }, [""]);
    loadSheetCard.appendChild(loadSheetMsg);

    var ddsHost = ui.el("div", { class: "td-doc-dds-mount" });
    container.appendChild(sharedSection);
    container.appendChild(ddsHost);
    container.appendChild(loadSheetCard);

    var docShared = {
      ui: ui,
      useSharedContainerPicker: true,
      getContainers: function () {
        return containers;
      },
      getSharedContainerId: function () {
        return selectedContainerId;
      },
      onSharedContainerChange: function (fn) {
        if (typeof fn === "function") sharedContainerListeners.push(fn);
      },
      onContainersReloaded: function (fn) {
        CIS._tdDocOnContainersLoaded = fn;
      },
      onDdsStatus: function (text, isError) {
        setStatus(text, !!isError);
      },
    };

    if (CIS.mountEudrDdsEditor) {
      CIS.mountEudrDdsEditor(ddsHost, ctx, docShared);
    } else {
      ddsHost.appendChild(
        ui.el("p", { class: "error-box" }, [
          "EUDR editor module failed to load — hard-refresh CIS (Ctrl+F5).",
        ])
      );
    }

    function setLoadSheetMsg(text) {
      loadSheetMsg.textContent = text || "";
      if (text) loadSheetMsg.classList.remove("td-doc-action-error--hidden");
      else loadSheetMsg.classList.add("td-doc-action-error--hidden");
    }

    btnLoadSheet.addEventListener("click", async function () {
      if (!selectedContainerId) return;
      setLoadSheetMsg("");
      var prevLabel = btnLoadSheet.textContent;
      btnLoadSheet.disabled = true;
      btnLoadSheet.textContent = "Loading…";
      var busy = showBusyModal(
        "Container documentation",
        "Loading container manifest (page 1)…"
      );
      try {
        var manifest = await ctx.api.traceability(
          "/containers/" + encodeURIComponent(selectedContainerId) + "/manifest"
        );
        if (!manifest || !manifest.header) {
          throw new Error("Manifest did not return container header data.");
        }
        if (
          !CIS.prepareContainerSheetManifest ||
          !CIS.showContainerSheetPreview ||
          !CIS.fetchContainerTraceabilityPack
        ) {
          throw new Error("Container sheet module not loaded.");
        }
        busy.setMessage("Loading in-container bags…");
        manifest = await CIS.prepareContainerSheetManifest(ctx.api, manifest);
        if (!(manifest._sheet_loading_rows || []).length) {
          throw new Error("No in-container bags found. Check Bags Status → Into container.");
        }
        busy.setMessage("Resolving producers and farm GPS (page 2)…");
        var tracePack = await CIS.fetchContainerTraceabilityPack(
          ctx.api,
          selectedContainerId
        );
        busy.close();
        await CIS.showContainerSheetPreview(manifest, "documentation", {
          traceabilityPack: tracePack,
        });
      } catch (e) {
        busy.close();
        setLoadSheetMsg("Could not open load sheet: " + (e.message || e));
      } finally {
        if (selectedContainerId) {
          btnLoadSheet.disabled = false;
          btnLoadSheet.textContent = prevLabel;
        }
        syncDocButtons();
      }
    });

    btnTraceCsv.addEventListener("click", async function () {
      if (!selectedContainerId) return;
      setLoadSheetMsg("");
      btnTraceCsv.disabled = true;
      try {
        if (!CIS.downloadTraceabilityLocationSheetCsv) {
          throw new Error("Location sheet module not loaded.");
        }
        await CIS.downloadTraceabilityLocationSheetCsv(ctx.api, selectedContainerId);
      } catch (e) {
        setLoadSheetMsg("CSV download failed: " + (e.message || e));
      } finally {
        syncDocButtons();
      }
    });

    function syncDocButtons() {
      var on = !!selectedContainerId;
      btnLoadSheet.disabled = !on;
      btnTraceCsv.disabled = !on;
      if (!on) {
        btnLoadSheet.title = "Choose a container in the section above.";
        btnTraceCsv.title = "Choose a container in the section above.";
      } else {
        btnLoadSheet.removeAttribute("title");
        btnTraceCsv.removeAttribute("title");
      }
    }

    async function loadContainers() {
      setStatus("Loading containers…", false);
      try {
        var data = await ctx.api.traceability("/containers");
        containers = (data && data.containers) || [];
        containers.sort(function (a, b) {
          return String(b.created_at || "").localeCompare(String(a.created_at || ""));
        });
        paintContainerSelect();
        setStatus("", false);
        if (CIS._tdDocOnContainersLoaded) CIS._tdDocOnContainersLoaded(containers);
      } catch (e) {
        setStatus("Could not load containers: " + (e.message || e), true);
      }
    }

    await loadContainers();
    notifySharedContainerChange();
  }

  CIS.modules.push({
    id: "traceability_documentation",
    title: "Traceability Documentation",
    section: "Production",
    kind: "lookup",
    order: 18,
    icon: "traceability",
    description: "Two-page container PDF (load + traceability location) and EUDR declaration",
    requires: "traceability.containers",
    render: render,
  });
})();
