/**
 * SISTEMA V2.0 DE TOXICOVIGILANCIA — HOSPITAL NACIONAL CAYETANO HEREDIA (HNCH)
 * CENTRO DE INFORMACIÓN Y ASISTENCIA TOXICOLÓGICA (CIAT)
 *
 * ARCHIVO COMPARTIDO: Compartido/js/soporte_remoto.js
 * - Registro automático de Service Worker (Modo Offline + Actualización desde GitHub Pages).
 * - Comprobación de nuevas versiones vía version.json y botón "Actualizar Sistema" sin pérdida de datos.
 * - Grabadora silenciosa de errores JS (window.onerror / unhandledrejection).
 * - Generador de Paquete de Diagnóstico 100% Anonimizado (protección de privacidad de pacientes)
 *   con descarga directa (.json) y envío opcional a Google Apps Script (Drive privado de soporte).
 */

(function (global) {
  "use strict";

  const ERROR_LOG_KEY = "HNCH_TOX_ERROR_LOG";
  const BUILD_KEY = "HNCH_TOX_APP_BUILD";
  const WEBHOOK_KEY = "HNCH_TOX_SOPORTE_WEBHOOK_URL";
  const DEFAULT_WEBHOOK_URL = "https://script.google.com/macros/s/AKfycbzLBvxDhMCfZoFYajpBppTRYTedxKAaku6ATw6eIegreF5GobbuMQokZ23Vkzcdog-K/exec";
  const MAX_ERRORS = 60;
  const LOCAL_BUILD_FALLBACK = "20261201-07";
  const LOCAL_VERSION_FALLBACK = "2.1.6";

  function calcularRutaRaiz() {
    let rawPath = window.location.pathname.replace(/\\/g, "/");
    try { rawPath = decodeURIComponent(rawPath); } catch (e) {}
    const path = rawPath.toLowerCase();
    if (path.includes("/compartido/vistas/")) return "../../";
    if (
      path.includes("/interconsulta/") ||
      path.includes("/teleinterconsulta/") ||
      path.includes("/consultorio externo/") ||
      path.includes("/consultorio%20externo/") ||
      path.includes("/nota evolución/") ||
      path.includes("/nota evolucion/") ||
      path.includes("/nota%20evoluci")
    ) {
      return "../";
    }
    return "./";
  }

  function esContextoWeb() {
    return window.location.protocol === "https:" || window.location.protocol === "http:";
  }

  function escapeStr(val) {
    if (val === undefined || val === null) return "";
    return String(val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fechaHoraLocalLegible() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  /* ==========================================================================
     1. GRABADORA AUTOMÁTICA DE ERRORES EN SEGUNDO PLANO
     ========================================================================== */
  function leerLogErrores() {
    try {
      const raw = localStorage.getItem(ERROR_LOG_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function registrarError(entrada) {
    try {
      const logs = leerLogErrores();
      logs.unshift({
        fecha_local: fechaHoraLocalLegible(),
        pagina: window.location.pathname,
        tipo: entrada.tipo || "error",
        mensaje: String(entrada.mensaje || "Error desconocido").slice(0, 400),
        archivo: String(entrada.archivo || "").slice(0, 200),
        linea: entrada.linea || null,
        columna: entrada.columna || null,
        stack: String(entrada.stack || "").slice(0, 600)
      });
      if (logs.length > MAX_ERRORS) logs.length = MAX_ERRORS;
      localStorage.setItem(ERROR_LOG_KEY, JSON.stringify(logs));
    } catch (e) {}
  }

  window.addEventListener("error", function (event) {
    registrarError({
      tipo: "js_error",
      mensaje: event.message || "Error de ejecución",
      archivo: event.filename || "",
      linea: event.lineno || null,
      columna: event.colno || null,
      stack: event.error && event.error.stack ? event.error.stack : ""
    });
  });

  window.addEventListener("unhandledrejection", function (event) {
    const reason = event.reason;
    registrarError({
      tipo: "promise_rejection",
      mensaje: reason && reason.message ? reason.message : String(reason || "Promesa rechazada"),
      stack: reason && reason.stack ? reason.stack : ""
    });
  });

  /* ==========================================================================
     2. REGISTRO DE SERVICE WORKER Y COMPROBACIÓN DE ACTUALIZACIONES
     ========================================================================== */
  let ultimaVersionRemota = null;

  function registrarServiceWorker() {
    if (!esContextoWeb() || !("serviceWorker" in navigator)) return;
    const swUrl = calcularRutaRaiz() + "sw.js";
    navigator.serviceWorker.register(swUrl).then((reg) => {
      try { reg.update(); } catch (e) {}
    }).catch((err) => {
      console.warn("[SoporteRemoto] Service Worker no registrado:", err);
    });
  }

  function mostrarAvisoSuperiorCentral(titulo, subtitulo = "", tipo = "ok", duracionMs = 4500) {
    const prev = document.getElementById("hnchToastSuperiorCentral");
    if (prev) prev.remove();
    const borderCol = tipo === "error" ? "#ef4444" : "#10b981";
    const bgCol = tipo === "error" ? "#7f1d1d" : "#0b2545";
    const toast = document.createElement("div");
    toast.id = "hnchToastSuperiorCentral";
    toast.style.cssText = `position:fixed;top:18px;left:50%;transform:translateX(-50%);z-index:99999;background:${bgCol};color:#ffffff;padding:12px 20px;border-radius:10px;border-bottom:4px solid ${borderCol};box-shadow:0 12px 32px rgba(0,0,0,0.32);font-family:'Segoe UI',system-ui,sans-serif;font-size:13px;max-width:460px;text-align:center;line-height:1.45;`;
    toast.innerHTML = `<div style="font-weight:800;font-size:13.5px;">${titulo}</div>` + (subtitulo ? `<div style="color:#e2e8f0;font-size:12px;margin-top:3px;">${subtitulo}</div>` : "");
    document.body.appendChild(toast);
    setTimeout(() => { try { toast.remove(); } catch (e) {} }, duracionMs);
  }

  async function verificarActualizacionRemota(mostrarSiActualizado = false) {
    if (!esContextoWeb()) {
      if (mostrarSiActualizado) {
        mostrarAvisoSuperiorCentral("❌ Error en actualizar", "", "error", 3500);
      }
      return { disponible: false, modoLocal: true };
    }

    try {
      const url = calcularRutaRaiz() + "version.json?t=" + Date.now();
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const info = await res.json();
      ultimaVersionRemota = info;

      const buildLocal = localStorage.getItem(BUILD_KEY) || "";
      if (!buildLocal) {
        localStorage.setItem(BUILD_KEY, info.build || LOCAL_BUILD_FALLBACK);
        if (mostrarSiActualizado) {
          mostrarAvisoSuperiorCentral("✅ Actualizado", "", "ok", 3000);
        }
        return { disponible: false, info };
      }

      if (info.build && info.build !== buildLocal) {
        mostrarBannerActualizacion(info);
        if (mostrarSiActualizado) {
          actualizarSistemaAhora(info.build);
        }
        return { disponible: true, info };
      }

      if (mostrarSiActualizado) {
        mostrarAvisoSuperiorCentral("✅ Actualizado", "", "ok", 3000);
      }
      return { disponible: false, info };
    } catch (err) {
      if (mostrarSiActualizado) {
        mostrarAvisoSuperiorCentral("❌ Error en actualizar", "", "error", 3500);
      }
      return { disponible: false, error: err.message };
    }
  }

  function mostrarBannerActualizacion(info) {
    const slot = document.getElementById("bannerActualizacionRemota");
    if (!slot) return;
    slot.style.display = "flex";
    slot.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
        <span style="font-size:18px;">🆕</span>
        <div>
          <strong style="color:#065f46;font-size:13px;">Nueva actualización del sistema disponible (v${escapeStr(info.version || "2.1")})</strong>
          <div style="font-size:11.5px;color:#047857;">${escapeStr(info.notas || "Mejoras y correcciones de estabilidad. Sus datos locales se mantienen intactos.")}</div>
        </div>
      </div>
      <button type="button" id="btnAplicarActualizacionBanner" style="background:#059669;color:#ffffff;border:none;padding:8px 16px;border-radius:7px;font-weight:700;font-size:12.5px;cursor:pointer;white-space:nowrap;">
        🔄 Actualizar ahora
      </button>
    `;
    const btn = document.getElementById("btnAplicarActualizacionBanner");
    if (btn) {
      btn.addEventListener("click", () => actualizarSistemaAhora(info.build));
    }
  }

  async function actualizarSistemaAhora(nuevoBuild) {
    try {
      // 1. Limpiar únicamente los cachés de archivos estáticos (NUNCA tocar localStorage ni sessionStorage)
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      // 2. Forzar actualización del Service Worker si existe
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const reg of regs) {
          try {
            if (reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
            await reg.update();
          } catch (e) {}
        }
      }
      // 3. Guardar el nuevo identificador de compilación
      const buildAGuardar = nuevoBuild || (ultimaVersionRemota && ultimaVersionRemota.build) || "";
      if (buildAGuardar) {
        localStorage.setItem(BUILD_KEY, buildAGuardar);
      }
      // 4. Marcar recarga exitosa y recargar desde red limpiando caché
      try { sessionStorage.setItem("HNCH_TOX_JUST_UPDATED", "1"); } catch (e) {}
      const url = new URL(window.location.href);
      url.searchParams.set("_upd", Date.now().toString());
      window.location.replace(url.toString());
    } catch (err) {
      window.location.reload();
    }
  }

  /* ==========================================================================
     3. GENERADOR DE PAQUETE DE DIAGNÓSTICO 100% ANONIMIZADO
     ========================================================================== */
  function anonimizarCaso(c, idx) {
    if (!c || typeof c !== "object") return c;
    const copia = { ...c };
    const cod = String(idx + 1).padStart(4, "0");

    // Reemplazar datos identificables del paciente y familiares preservando estructura y longitudes
    copia.nombre_paciente = `PACIENTE_ANON_${cod}`;
    copia.dni_paciente = `0000${cod}`;
    copia.dni = `0000${cod}`;
    copia.numero_documento = `0000${cod}`;
    copia.historia_clinica = `HC-ANON-${cod}`;
    if (copia.familiar_a_cargo) copia.familiar_a_cargo = `FAMILIAR_ANON_${cod}`;
    if (copia.familiar_responsable) copia.familiar_responsable = `FAMILIAR_ANON_${cod}`;
    if (copia.familiar_acompanante) copia.familiar_acompanante = `FAMILIAR_ANON_${cod}`;
    if (copia.dni_firmante) copia.dni_firmante = `1000${cod}`;
    if (copia.celular_familiar_cargo) copia.celular_familiar_cargo = "900000000";
    if (copia.telefono) copia.telefono = "900000000";
    if (copia.telefono_familiar) copia.telefono_familiar = "900000000";
    if (copia.contacto_telefono) copia.contacto_telefono = "900000000";
    if (copia.contacto_whatsapp) copia.contacto_whatsapp = "900000000";
    if (copia.contacto_email) copia.contacto_email = "anonimo@hnch.local";
    if (copia.direccion) copia.direccion = "[DIRECCION_ANONIMIZADA]";
    if (copia.nombre_archivo_pdf) copia.nombre_archivo_pdf = `ANON_PDF_${cod}.pdf`;
    if (copia.pdf_filename) copia.pdf_filename = `ANON_PDF_${cod}.pdf`;
    if (copia.ruta_pdf_fisico) copia.ruta_pdf_fisico = `[RUTA_ANONIMIZADA]/ANON_PDF_${cod}.pdf`;

    // No incluir imágenes Base64 pesadas en el paquete de diagnóstico (solo su conteo y tamaño)
    if (Array.isArray(copia.anexos)) {
      copia.anexos = copia.anexos.map((a, i) => ({
        id: a.id || `IMG_${i}`,
        tipo: a.tipo || "Anexo",
        bytes_aprox: a.dataUrl ? a.dataUrl.length : 0
      }));
    }
    return copia;
  }

  function construirPaqueteDiagnostico(descripcionUsuario = "", incluirCasosAnonimizados = true) {
    const casosRaw = (typeof MotorAlmacenamiento !== "undefined" && typeof MotorAlmacenamiento.obtenerCasos === "function")
      ? MotorAlmacenamiento.obtenerCasos()
      : [];

    let bytesTotalLs = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        const v = localStorage.getItem(k) || "";
        bytesTotalLs += (k.length + v.length) * 2;
      }
    } catch (e) {}

    let correlativos = {};
    try { correlativos = JSON.parse(localStorage.getItem("HNCH_TOX_CORRELATIVOS") || "{}"); } catch (e) {}

    const conteoModalidades = { interconsulta: 0, teleinterconsulta: 0, consultorio: 0, nota_evolucion: 0 };
    casosRaw.forEach((c) => {
      const m = String(c.modalidad || "").toLowerCase();
      if (m.includes("evolucion") || m.includes("evolución") || m.includes("evo")) conteoModalidades.nota_evolucion++;
      else if (m.includes("tele")) conteoModalidades.teleinterconsulta++;
      else if (m.includes("consultorio") || m.includes("ambulatorio")) conteoModalidades.consultorio++;
      else conteoModalidades.interconsulta++;
    });

    return {
      tipo: "HNCH_TOX_DIAGNOSTICO_SOPORTE_V1",
      anonimizado: true,
      fecha_generacion_local: fechaHoraLocalLegible(),
      fecha_generacion_iso: new Date().toISOString(),
      descripcion_usuario: String(descripcionUsuario || "").trim() || "(Sin descripción adicional)",
      entorno: {
        version_local: localStorage.getItem(BUILD_KEY) || LOCAL_BUILD_FALLBACK,
        url_actual: window.location.href.split("?")[0],
        protocolo: window.location.protocol,
        online: navigator.onLine,
        navegador: navigator.userAgent,
        pantalla: `${window.screen.width}x${window.screen.height}`,
        uso_localstorage_kb: Number((bytesTotalLs / 1024).toFixed(1)),
        total_casos: casosRaw.length,
        conteo_modalidades: conteoModalidades,
        correlativos: correlativos
      },
      errores_registrados: leerLogErrores(),
      casos_anonimizados: incluirCasosAnonimizados ? casosRaw.map(anonimizarCaso) : []
    };
  }

  function descargarPaqueteDiagnostico(descripcionUsuario, incluirCasos) {
    const pkg = construirPaqueteDiagnostico(descripcionUsuario, incluirCasos);
    const json = JSON.stringify(pkg, null, 2);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
    const a = document.createElement("a");
    a.href = url;
    a.download = `Diagnostico_CIAT_${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return pkg;
  }

  async function enviarPaqueteAWebhook(descripcionUsuario, incluirCasos) {
    const webhookUrl = ((localStorage.getItem(WEBHOOK_KEY) || "").trim()) || DEFAULT_WEBHOOK_URL;
    if (!webhookUrl) {
      return { ok: false, error: "No hay URL de envío automático configurada." };
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return { ok: false, error: "Sin conexión a internet" };
    }
    const pkg = construirPaqueteDiagnostico(descripcionUsuario, incluirCasos);
    try {
      const res = await fetch(webhookUrl, {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(pkg)
      });
      if (!res.ok) {
        return { ok: false, error: "HTTP " + res.status };
      }
      const txt = await res.text();
      let data = null;
      try { data = JSON.parse(txt); } catch (e) {}
      if (data && data.ok === true) {
        return { ok: true, pkg, filename: data.filename || "" };
      }
      return { ok: false, error: (data && data.error) ? data.error : "Google Apps Script no confirmó el guardado (revise acceso 'Cualquier persona')" };
    } catch (err) {
      return { ok: false, error: err.message || "Error de red al enviar diagnóstico" };
    }
  }

  async function reportarErrorDirecto() {
    mostrarAvisoSuperiorCentral("⏳ Enviando reporte...", "", "ok", 4000);
    const res = await enviarPaqueteAWebhook("Reporte automático en 1 clic (detalles por WhatsApp)", true);
    if (res && res.ok) {
      mostrarAvisoSuperiorCentral("✅ Reporte enviado", "Puede avisar por WhatsApp con su audio o foto.", "ok", 4500);
    } else {
      mostrarAvisoSuperiorCentral("❌ Error al reportar", "Verifique su conexión a internet e intente nuevamente.", "error", 4500);
    }
    return res;
  }

  /* ==========================================================================
     4. MODAL AMIGABLE PARA EL MÉDICO ("REPORTAR ERROR / DIAGNÓSTICO")
     ========================================================================== */
  function abrirModalDiagnostico() {
    let modal = document.getElementById("hnchModalSoporteRemoto");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "hnchModalSoporteRemoto";
      modal.style.cssText = "position:fixed;inset:0;background:rgba(15,23,42,0.62);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px;font-family:'Segoe UI',system-ui,sans-serif;";
      document.body.appendChild(modal);
    }

    const errores = leerLogErrores();
    const webhookConfigurado = !!(((localStorage.getItem(WEBHOOK_KEY) || "").trim()) || DEFAULT_WEBHOOK_URL);

    modal.innerHTML = `
      <div style="background:#ffffff;border-radius:14px;max-width:540px;width:100%;box-shadow:0 20px 50px rgba(0,0,0,0.28);overflow:hidden;border:1px solid #cbd5e1;">
        <div style="background:#0b2545;color:#ffffff;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div style="font-size:15px;font-weight:800;">🛠️ Reportar Error / Diagnóstico para Soporte</div>
            <div style="font-size:11.5px;color:#cbd5e1;margin-top:2px;">Envía el estado técnico del sistema sin exponer datos de pacientes</div>
          </div>
          <button type="button" id="btnCerrarModalSoporte" style="background:transparent;border:none;color:#ffffff;font-size:20px;cursor:pointer;line-height:1;">✕</button>
        </div>

        <div style="padding:18px 20px;color:#1e293b;font-size:13px;">
          <div style="background:#ecfdf5;border:1px solid #a7f3d0;border-left:4px solid #059669;padding:10px 12px;border-radius:6px;margin-bottom:14px;font-size:12px;color:#065f46;">
            🔒 <b>Privacidad clínica protegida:</b> Nombres, DNIs, historias clínicas y teléfonos se <b>anonimizan automáticamente</b> antes de crear el archivo de diagnóstico.
          </div>

          <div style="display:flex;gap:10px;margin-bottom:14px;font-size:12px;">
            <div style="flex:1;background:#f8fafc;border:1px solid #e2e8f0;padding:8px 10px;border-radius:8px;">
              <div style="color:#64748b;">Errores técnicos capturados</div>
              <div style="font-size:16px;font-weight:800;color:${errores.length > 0 ? '#dc2626' : '#0f766e'};">${errores.length} registro(s)</div>
            </div>
            <div style="flex:1;background:#f8fafc;border:1px solid #e2e8f0;padding:8px 10px;border-radius:8px;">
              <div style="color:#64748b;">Compilación actual</div>
              <div style="font-size:14px;font-weight:800;color:#17365d;">${escapeStr(localStorage.getItem(BUILD_KEY) || LOCAL_BUILD_FALLBACK)}</div>
            </div>
          </div>

          <label style="display:block;font-weight:700;font-size:12.5px;margin-bottom:6px;color:#0f172a;">
            ¿Qué ocurrió? (breve descripción opcional)
          </label>
          <textarea id="txtDescErrorSoporte" rows="3" placeholder="Ej. Al imprimir la interconsulta del turno noche no cargó el puntaje PSS..." style="width:100%;box-sizing:border-box;padding:9px 11px;border:1.5px solid #cbd5e1;border-radius:8px;font-family:inherit;font-size:12.5px;resize:vertical;margin-bottom:12px;"></textarea>

          <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:#334155;margin-bottom:14px;cursor:pointer;">
            <input type="checkbox" id="chkIncluirCasosAnon" checked style="width:16px;height:16px;">
            <span>Incluir copia <b>anonimizada</b> de los registros (permite reproducir exactamente el fallo)</span>
          </label>

          <div id="soporteEstadoMsg" style="display:none;margin-bottom:12px;padding:8px 12px;border-radius:6px;font-size:12px;font-weight:600;"></div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;border-top:1px solid #e2e8f0;padding-top:14px;">
            <button type="button" id="btnDescargarDiagSoporte" style="background:#17365d;color:#ffffff;border:none;padding:9px 14px;border-radius:8px;font-weight:700;font-size:12.5px;cursor:pointer;">
              📥 Descargar Diagnóstico (.json)
            </button>
            ${webhookConfigurado ? `
              <button type="button" id="btnEnviarDriveSoporte" style="background:#059669;color:#ffffff;border:none;padding:9px 14px;border-radius:8px;font-weight:700;font-size:12.5px;cursor:pointer;">
                📤 Enviar Directo a Soporte
              </button>
            ` : ""}
          </div>
          <div style="font-size:11px;color:#64748b;margin-top:10px;text-align:right;">
            Luego envíe el archivo descargado por WhatsApp o correo al área de soporte técnico.
          </div>
        </div>
      </div>
    `;

    modal.style.display = "flex";

    document.getElementById("btnCerrarModalSoporte").addEventListener("click", () => {
      modal.style.display = "none";
    });
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.style.display = "none";
    });

    document.getElementById("btnDescargarDiagSoporte").addEventListener("click", () => {
      const desc = document.getElementById("txtDescErrorSoporte").value;
      const incl = document.getElementById("chkIncluirCasosAnon").checked;
      descargarPaqueteDiagnostico(desc, incl);
      const msg = document.getElementById("soporteEstadoMsg");
      msg.style.display = "block";
      msg.style.background = "#ecfdf5";
      msg.style.color = "#065f46";
      msg.textContent = "✅ Archivo Diagnostico_CIAT_*.json descargado. Envíelo al responsable técnico para su corrección remota.";
    });

    const btnDrive = document.getElementById("btnEnviarDriveSoporte");
    if (btnDrive) {
      btnDrive.addEventListener("click", async () => {
        btnDrive.disabled = true;
        btnDrive.textContent = "Enviando...";
        const desc = document.getElementById("txtDescErrorSoporte").value;
        const incl = document.getElementById("chkIncluirCasosAnon").checked;
        const res = await enviarPaqueteAWebhook(desc, incl);
        const msg = document.getElementById("soporteEstadoMsg");
        msg.style.display = "block";
        if (res.ok) {
          msg.style.background = "#ecfdf5";
          msg.style.color = "#065f46";
          msg.textContent = "✅ Diagnóstico enviado automáticamente a la carpeta de soporte.";
        } else {
          msg.style.background = "#fef2f2";
          msg.style.color = "#991b1b";
          msg.textContent = "⚠️ No se pudo enviar automáticamente (" + res.error + "). Use el botón 'Descargar Diagnóstico (.json)'.";
        }
        btnDrive.disabled = false;
        btnDrive.textContent = "📤 Enviar Directo a Soporte";
      });
    }
  }

  /* ==========================================================================
     5. INICIALIZACIÓN AUTOMÁTICA
     ========================================================================== */
  document.addEventListener("DOMContentLoaded", function () {
    registrarServiceWorker();
    try {
      if (sessionStorage.getItem("HNCH_TOX_JUST_UPDATED") === "1") {
        sessionStorage.removeItem("HNCH_TOX_JUST_UPDATED");
        mostrarAvisoSuperiorCentral("✅ Actualizado", "", "ok", 3500);
      }
    } catch (e) {}
    // Comprobar silenciosamente si hay actualización en GitHub Pages
    if (esContextoWeb()) {
      setTimeout(() => { verificarActualizacionRemota(false); }, 1200);
    }
  });

  const SoporteRemoto = {
    ERROR_LOG_KEY,
    BUILD_KEY,
    WEBHOOK_KEY,
    leerLogErrores,
    registrarError,
    limpiarLogErrores: function () {
      try { localStorage.removeItem(ERROR_LOG_KEY); } catch (e) {}
    },
    verificarActualizacionRemota,
    actualizarSistemaAhora,
    construirPaqueteDiagnostico,
    descargarPaqueteDiagnostico,
    enviarPaqueteAWebhook,
    abrirModalDiagnostico,
    reportarErrorDirecto,
    configurarWebhook: function (url) {
      try { localStorage.setItem(WEBHOOK_KEY, String(url || "").trim()); } catch (e) {}
    },
    obtenerWebhook: function () {
      try { return localStorage.getItem(WEBHOOK_KEY) || ""; } catch (e) { return ""; }
    }
  };

  global.SoporteRemoto = SoporteRemoto;
})(typeof window !== "undefined" ? window : globalThis);
