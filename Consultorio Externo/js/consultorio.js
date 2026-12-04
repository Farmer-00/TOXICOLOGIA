/**
 * ==========================================================================
 * CIAT - HOSPITAL NACIONAL CAYETANO HEREDIA
 * CONTROLADOR ESPECIALISTA: CONSULTORIO EXTERNO TOXICOLÓGICO
 * Fase 2: Potenciación de Consulta Ambulatoria, Citas, Órdenes y Control
 * ==========================================================================
 */
"use strict";

// Constantes de Persistencia Unificada y Servicio Local
const UNIFIED_STORAGE_KEY = "HNCH_TOX_OPERATIONAL_DB";
const SERVER_URL = "http://127.0.0.1:8765";
const SERVER_TOKEN = "HNCH_TOX_V33_LOCAL_ARCHIVE_8F3D2A";
const PDF_TARGET_FOLDER = "Consultorio Externo/Generacion PDF Consultorio Externo";

// Estado de la consulta activa
let currentCase = {
  id: null,
  case_id: null,
  fecha_hora_atencion: "",
  fecha_hora_registro: "",
  tipo_atencion_ce: "Primera Consulta Toxicológica",
  numero_cita: "1ra Consulta ambulatoria",
  evolucion_adherencia_ce: "",
  tipo_consulta_ce: "Exposición ocupacional crónica",
  tipo_flujo: "Consultorio externo",
  modalidad: "Consultorio externo - primera consulta",
  // Identificación
  dni: "",
  dni_paciente: "",
  historia_clinica: "",
  nombre_paciente: "",
  edad: "",
  edad_anios: "",
  sexo: "Femenino",
  estado_civil: "Soltero(a)",
  telefono: "",
  departamento: "LIMA",
  region: "LIMA",
  provincia: "LIMA",
  provincia_procedencia: "LIMA",
  distrito: "SAN MARTIN DE PORRES",
  distrito_procedencia: "SAN MARTIN DE PORRES",
  direccion: "",
  procedencia_tipo: "Domicilio",
  medico_evaluador: "",
  // Ocupacional & Exposición
  empresa_laboral: "",
  rubro_actividad: "Minería / Metalurgia",
  puesto_trabajo: "",
  tareas_especificas: "",
  tiempo_exposicion: "",
  agente_principal: "Plomo",
  grupo_toxico: "Metales pesados",
  via_exposicion: "Inhalatoria",
  uso_epp: "No usa",
  ventilacion_lugar: "Deficiente",
  // Antecedentes
  antecedentes_medicos: "",
  alergias: "Ninguna conocida",
  antecedente_intoxicacion_aguda: "No",
  detalle_intoxicacion_aguda: "",
  antecedente_autolesion: "No",
  medicacion_habitual: "",
  habitos_nocivos: "",
  // Somatometría & Vitales
  pas: "",
  pad: "",
  fc: "",
  fr: "",
  spo2: "",
  temp: "",
  peso_kg: "",
  talla_cm: "",
  imc_calculado: "",
  imc_categoria: "",
  examen_general: "",
  examen_piel_faneras: "",
  examen_neurologico: "",
  examen_cardiorespiratorio: "",
  examen_abdomen: "",
  // SAD PERSONS
  sad_sex_male: 0,
  sad_age: 0,
  sad_depression: 0,
  sad_prev_attempt: 0,
  sad_ethanol: 0,
  sad_rational_loss: 0,
  sad_support_lacking: 0,
  sad_organized_plan: 0,
  sad_no_spouse: 0,
  sad_sickness: 0,
  sad_score: 0,
  sad_risk_level: "Bajo",
  sad_clinical_guidance: "",
  // Laboratorio
  plomo_sangre: "",
  mercurio_orina_sangre: "",
  arsenico_orina: "",
  colinesterasa_serica: "",
  hemograma_hb: "",
  creatinina: "",
  urea: "",
  tgo_ast: "",
  tgp_alt: "",
  otros_laboratorios: "",
  comparativa_previos: "",
  // Diagnóstico
  dx_principal: "Efecto tóxico del plomo y sus compuestos",
  cie10_principal: "T56.0",
  diagnostico_1: "Efecto tóxico del plomo y sus compuestos",
  cie10_1: "T56.0",
  certeza_dx_1: "Confirmado",
  dx_secundario: "",
  cie10_secundario: "",
  diagnostico_2: "",
  cie10_2: "",
  certeza_dx_2: "Probable",
  analisis_toxicologico: "",
  // Órdenes de Control y Próxima Cita
  orden_perfil_hepatico: false,
  orden_funcion_renal: false,
  orden_colinesterasa: false,
  orden_metales_pesados: false,
  orden_salud_mental: false,
  examenes_solicitados_control: "",
  proxima_cita_fecha: "",
  proxima_cita_intervalo: "A los 30 días",
  indicaciones_paciente_ce: "Asistir en ayunas para la toma de muestras de control. Evitar reexposición a fuentes contaminantes. Cumplir la medicación indicada y acudir por Emergencia ante cualquier signo de alarma.",
  plan_terapeutico: "",
  // Contra-referencia
  contraref_ipress_destino: "",
  contraref_motivo: "Alta toxicológica con seguimiento periódico",
  contraref_indicaciones_ipress: "",
  contraref_signos_alarma: "Cefalea intensa, cólico abdominal persistente, debilidad neuromuscular, cambios conductuales."
};

let unsavedChanges = false;

// ==========================================================================
// CAPA DE ACCESO A LA BASE DE DATOS UNIFICADA (HNCH_TOX_OPERATIONAL_DB)
// ==========================================================================
function obtenerTodosLosCasosUnificados() {
  if (typeof MotorAlmacenamiento !== "undefined" && typeof MotorAlmacenamiento.obtenerCasos === "function") {
    return MotorAlmacenamiento.obtenerCasos();
  }
  try {
    const raw = localStorage.getItem(UNIFIED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : (parsed.records || []);
    }
  } catch (e) {
    console.warn("Error leyendo base unificada:", e);
  }
  return [];
}

function obtenerCasosConsultorio() {
  const todos = obtenerTodosLosCasosUnificados();
  return todos.filter(c => {
    const flujo = String(c.tipo_flujo || "").toLowerCase();
    const mod = String(c.modalidad || "").toLowerCase();
    const id = String(c.case_id || c.id || "");
    return flujo.includes("consultorio") || mod.includes("consultorio") || id.startsWith("HNCH-CE-") || id.startsWith("CE-");
  });
}

// ==========================================================================
// INICIALIZACIÓN
// ==========================================================================
document.addEventListener("DOMContentLoaded", () => {
  if (typeof Autenticacion !== "undefined") {
    if (!Autenticacion.verificarAccesoProtegido()) return;
    if (typeof Autenticacion.tienePermiso === "function" && !Autenticacion.tienePermiso("modulo_ce")) {
      alert("No cuenta con permisos para acceder al módulo de Consultorio Externo.");
      window.location.href = "../index.html";
      return;
    }
    if (typeof Autenticacion.renderizarBarraSesion === "function") {
      Autenticacion.renderizarBarraSesion("barraSesionUsuario");
    }
  }
  initDateTime();
  setupTabs();
  setupTipoAtencionListener();
  setupDniSearch();
  setupImcCalculators();
  setupSadPersons();
  setupCie10Autocomplete();
  setupDraftGenerators();
  setupOrdenesControlListeners();
  setupProximaCitaDefaults();
  setupFormListeners();
  setupPdfActions();
  renderCasesTable();
  updateKpiSummary();
  setupBackButton();
  setupMedicosSincronizacion();
});

// ==========================================================================
// SINCRONIZACIÓN REACTIVA DE MÉDICOS EVALUADORES CIAT
// ==========================================================================
function setupMedicosSincronizacion() {
  const repoblarMedicos = () => {
    const selEvaluador = document.getElementById("medico_evaluador");
    if (selEvaluador && typeof MotorAlmacenamiento !== "undefined" && typeof MotorAlmacenamiento.obtenerMedicosEvaluadores === "function") {
      const medicos = MotorAlmacenamiento.obtenerMedicosEvaluadores().filter(m => m.activo !== false);
      const valPrev = selEvaluador.value || (currentCase ? currentCase.medico_evaluador : "");
      selEvaluador.innerHTML = '<option value="">Seleccione Médico Evaluador...</option>' + medicos.map(m => {
        const cmpRne = [m.cmp ? "CMP: " + m.cmp : "", m.rne ? "RNE: " + m.rne : ""].filter(Boolean).join(" — ");
        const txt = cmpRne ? (m.nombreCompleto + " (" + cmpRne + ")") : m.nombreCompleto;
        return '<option value="' + m.nombreCompleto + '">' + txt + '</option>';
      }).join("");
      if (valPrev) {
        selEvaluador.value = valPrev;
      } else {
        // Autoseleccionar al médico con sesión activa si figura en el catálogo
        let autoselect = "";
        if (typeof Autenticacion !== "undefined" && typeof Autenticacion.obtenerSesionActual === "function") {
          const ses = Autenticacion.obtenerSesionActual();
          if (ses && ses.nombre) {
            const normSes = String(ses.nombre).trim().toLowerCase();
            const match = medicos.find(m => String(m.nombreCompleto || "").trim().toLowerCase() === normSes || String(m.nombreCompleto || "").trim().toLowerCase().includes(normSes));
            if (match) autoselect = match.nombreCompleto;
          }
        }
        selEvaluador.value = autoselect;
      }
      if (currentCase) currentCase.medico_evaluador = selEvaluador.value;
    }
  };

  repoblarMedicos();

  // 1. Listener para evento personalizado 'hnch_usuarios_updated'
  window.addEventListener("hnch_usuarios_updated", () => {
    repoblarMedicos();
  });

  // 2. Listener para cambios en 'HNCH_TOX_USERS_LAST_UPDATE' vía evento 'storage' (cross-window)
  window.addEventListener("storage", (e) => {
    if (
      e.key === "HNCH_TOX_USERS_LAST_UPDATE" ||
      e.key === "HNCH_TOX_MEDICOS_EVALUADORES" ||
      e.key === "HNCH_TOX_USUARIOS"
    ) {
      repoblarMedicos();
    }
  });

  // 3. Al reenfocar la ventana de Consultorio Externo
  let ultimoTimestamp = localStorage.getItem("HNCH_TOX_USERS_LAST_UPDATE") || "";
  window.addEventListener("focus", () => {
    const actualTimestamp = localStorage.getItem("HNCH_TOX_USERS_LAST_UPDATE") || "";
    if (actualTimestamp && actualTimestamp !== ultimoTimestamp) {
      ultimoTimestamp = actualTimestamp;
      repoblarMedicos();
    }
  });

  // Sincronización reactiva completada mediante eventos hnch_usuarios_updated, storage y focus
}

function initDateTime() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const formatted = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const input = document.getElementById("fecha_hora_atencion");
  if (input && !input.value) {
    input.value = formatted;
    currentCase.fecha_hora_atencion = formatted;
    currentCase.fecha_hora_registro = formatted;
  }
}

function setupBackButton() {
  const backBtn = document.getElementById("btn-portal-principal");
  if (backBtn) {
    backBtn.addEventListener("click", (e) => {
      if (unsavedChanges) {
        if (!confirm("Tiene datos no guardados en el Consultorio Externo. ¿Desea volver al portal principal?")) {
          e.preventDefault();
        }
      }
    });
  }
}

// ==========================================================================
// SELECTOR DE TIPO DE ATENCIÓN Y EVOLUCIÓN DESDE ÚLTIMA CITA
// ==========================================================================
function setupTipoAtencionListener() {
  const sel = document.getElementById("tipo_atencion_ce");
  const box = document.getElementById("box_evolucion_adherencia");
  const numCita = document.getElementById("numero_cita");

  if (!sel) return;

  const syncBox = () => {
    const val = sel.value;
    currentCase.tipo_atencion_ce = val;
    if (val === "Control / Cita Sucesiva") {
      if (box) box.style.display = "block";
      currentCase.modalidad = "Consultorio externo - control";
      if (numCita && numCita.value === "1ra Consulta ambulatoria") {
        numCita.value = "2da Consulta (Control)";
        currentCase.numero_cita = "2da Consulta (Control)";
      }
    } else {
      if (box) box.style.display = "none";
      if (val === "Primera Consulta Toxicológica") {
        currentCase.modalidad = "Consultorio externo - primera consulta";
      } else {
        currentCase.modalidad = "Consultorio externo - control";
      }
    }
  };

  sel.addEventListener("change", syncBox);
  syncBox();
}

// ==========================================================================
// NAVEGACIÓN GUIADA (STEPPER) Y REGLA ESTRICTA DE VALIDACIÓN ENTRE SECCIONES
// ==========================================================================
const CLINICAL_TABS_ORDER = [
  "tab-identificacion",
  "tab-ocupacional",
  "tab-antecedentes",
  "tab-somatometria",
  "tab-sadpersons",
  "tab-laboratorio",
  "tab-diagnostico",
  "tab-plan",
  "tab-casos"
];

let firstMissingElementToFocus = null;

function getCleanFieldLabel(el) {
  if (el.id) {
    const labelFor = document.querySelector(`label[for="${el.id}"]`);
    if (labelFor && labelFor.textContent.trim()) {
      return labelFor.textContent.replace(/[*:]/g, "").trim();
    }
  }
  const groupLabel = el.closest(".form-group")?.querySelector("label");
  if (groupLabel && groupLabel.textContent.trim()) {
    return groupLabel.textContent.replace(/[*:]/g, "").trim();
  }
  if (el.placeholder) return el.placeholder;
  if (el.id) return el.id.replace(/_/g, " ");
  return "Campo obligatorio sin etiqueta";
}

function validateActiveTab(tabEl) {
  if (!tabEl) return true;

  const candidateInputs = tabEl.querySelectorAll("input, select, textarea");
  let hasMissing = false;
  firstMissingElementToFocus = null;

  candidateInputs.forEach(el => {
    // Ignorar si el elemento o sus contenedores están ocultos (ej. display: none)
    if (el.offsetParent === null && !el.getClientRects().length) return;
    const isHiddenParent = el.closest('[style*="display: none"], [style*="display:none"]');
    if (isHiddenParent) return;

    const isRequiredAttr = el.hasAttribute("required") || el.required === true;
    const isInsideRequiredGroup = Boolean(el.closest(".form-group.required"));

    if (isRequiredAttr || isInsideRequiredGroup) {
      const val = (el.value || "").trim();
      if (!val) {
        hasMissing = true;

        // Resaltar campo faltante con borde rojo (2px solid #dc2626) y fondo #fff5f5
        el.classList.add("input-validation-error");

        // Quitar resaltado de inmediato al interactuar con el campo
        const clearErr = () => {
          el.classList.remove("input-validation-error");
          el.removeEventListener("input", clearErr);
          el.removeEventListener("change", clearErr);
        };
        el.addEventListener("input", clearErr);
        el.addEventListener("change", clearErr);

        if (!firstMissingElementToFocus) {
          firstMissingElementToFocus = el;
        }
      }
    }
  });

  if (hasMissing) {
    if (firstMissingElementToFocus) {
      firstMissingElementToFocus.focus();
      firstMissingElementToFocus.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return false; // Bloquea el avance a la sección siguiente
  }

  return true;
}

function navigateStep(delta) {
  const currentTab = document.querySelector(".tab-content.active");
  const currentId = currentTab ? currentTab.id : CLINICAL_TABS_ORDER[0];
  const currentIndex = CLINICAL_TABS_ORDER.indexOf(currentId);

  if (currentIndex === -1) return;

  const targetIndex = currentIndex + delta;
  if (targetIndex < 0 || targetIndex >= CLINICAL_TABS_ORDER.length) return;

  const targetId = CLINICAL_TABS_ORDER[targetIndex];

  // Si avanza hacia adelante (delta > 0), validar obligatoriamente la sección actual
  if (delta > 0) {
    const isValid = validateActiveTab(currentTab);
    if (!isValid) return; // BLOQUEA el avance y resalta los campos en rojo silenciosamente
  }

  switchTab(targetId, true);
}

function switchTab(targetId, force = false) {
  const currentTab = document.querySelector(".tab-content.active");
  const currentId = currentTab ? currentTab.id : CLINICAL_TABS_ORDER[0];
  const currentIndex = CLINICAL_TABS_ORDER.indexOf(currentId);
  const targetIndex = CLINICAL_TABS_ORDER.indexOf(targetId);

  // Si se intenta saltar hacia adelante sin force (excepto hacia la pestaña de Casos Registrados)
  if (!force && targetId !== "tab-casos" && targetIndex > currentIndex && currentIndex !== -1) {
    const isValid = validateActiveTab(currentTab);
    if (!isValid) return false;
  }

  document.querySelectorAll(".clinical-tab").forEach(t => t.classList.remove("active"));
  document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));

  const targetTab = document.querySelector(`.clinical-tab[data-tab="${targetId}"]`);
  const targetContent = document.getElementById(targetId);

  if (targetTab && targetContent) {
    targetTab.classList.add("active");
    targetContent.classList.add("active");
    window.scrollTo({ top: 120, behavior: 'smooth' });
    syncStepperButtons(targetId);
  }
  return true;
}

function syncStepperButtons(activeTabId) {
  const stickyPrev = document.getElementById("sticky_btn_prev");
  const stickyNext = document.getElementById("sticky_btn_next");
  const stickySave = document.getElementById("btn_guardar_caso");

  const tabIndex = CLINICAL_TABS_ORDER.indexOf(activeTabId);

  if (stickyPrev) {
    stickyPrev.disabled = (tabIndex <= 0);
  }

  if (stickyNext) {
    if (tabIndex >= 7) {
      stickyNext.style.display = "none";
    } else {
      stickyNext.style.display = "inline-flex";
      stickyNext.disabled = false;
    }
  }

  if (stickySave) {
    if (tabIndex === 7) {
      stickySave.style.boxShadow = "0 2px 8px rgba(23, 54, 93, 0.25)";
    } else {
      stickySave.style.boxShadow = "";
    }
  }
}

function setupTabs() {
  const tabs = document.querySelectorAll(".clinical-tab");
  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      const targetId = tab.getAttribute("data-tab");
      switchTab(targetId);
    });
  });

  // Exponer a window para enlaces y eventos en HTML
  window.navigateStep = navigateStep;
  window.switchTab = switchTab;
  window.limpiarFormularioCompleto = () => {
    if (confirm("¿Está seguro de limpiar el formulario actual e iniciar una nueva atención ambulatoria?")) {
      resetConsultationForm();
      switchTab("tab-identificacion", true);
    }
  };

  syncStepperButtons("tab-identificacion");
}

// ==========================================================================
// BÚSQUEDA POR DNI, LÍNEA DE TIEMPO E HISTORIAL DE HOSPITALIZACIÓN PREVIA
// ==========================================================================
function setupDniSearch() {
  const dniInput = document.getElementById("search_dni_input");
  const searchBtn = document.getElementById("btn_search_dni");
  const clearBtn = document.getElementById("btn_clear_form");
  const tipoDocSelect = document.getElementById("buscarTipoDoc");

  if (tipoDocSelect && dniInput) {
    tipoDocSelect.addEventListener("change", () => {
      const tipo = tipoDocSelect.value;
      if (tipo === "DNI") {
        dniInput.placeholder = "Ej. 46892314";
        dniInput.maxLength = 8;
      } else if (tipo === "CE") {
        dniInput.placeholder = "Ej. 001234567";
        dniInput.maxLength = 12;
      } else if (tipo === "PASAPORTE") {
        dniInput.placeholder = "Ej. 112233445";
        dniInput.maxLength = 15;
      } else if (tipo === "SD") {
        dniInput.placeholder = "Sin Documento";
        dniInput.maxLength = 15;
      }
    });
  }

  if (searchBtn && dniInput) {
    searchBtn.addEventListener("click", () => performDniLookup(dniInput.value.trim()));
    dniInput.addEventListener("keypress", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        performDniLookup(dniInput.value.trim());
      }
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      if (confirm("¿Está seguro de limpiar el formulario actual e iniciar una nueva atención ambulatoria?")) {
        resetConsultationForm();
      }
    });
  }
}

function performDniLookup(dni) {
  if (!dni || dni.length < 4) {
    alert("Por favor, ingrese un número de documento de identidad (DNI/CE) o Historia Clínica válido.");
    return;
  }

  let perfil = null;
  // 1. Usar BuscadorDNI compartido si está disponible
  if (typeof BuscadorDNI !== "undefined" && typeof BuscadorDNI.buscar === "function") {
    try {
      perfil = BuscadorDNI.buscar(dni);
    } catch (e) {
      console.warn("Error en BuscadorDNI.buscar:", e);
    }
  }

  // 2. Fallback de lectura directa desde la base unificada si no se obtuvo perfil
  if (!perfil) {
    const todosCasos = obtenerTodosLosCasosUnificados();
    const cleanDni = dni.trim().replace(/[^\w]/g, "");
    const matching = todosCasos.filter(c => {
      const hc = String(c.historia_clinica || "").replace(/[^\w]/g, "");
      const d = String(c.dni_paciente || c.dni || c.numero_documento || "").replace(/[^\w]/g, "");
      return (cleanDni && (hc === cleanDni || d === cleanDni));
    });

    if (matching.length > 0) {
      const ep0 = matching[0];
      perfil = {
        documento: ep0.dni_paciente || ep0.dni || cleanDni,
        nombreCompleto: ep0.nombre_paciente || "No consignado",
        edad: ep0.edad_anios || ep0.edad || "",
        sexo: ep0.sexo || "",
        departamento: ep0.region || "LIMA",
        provincia: ep0.provincia_procedencia || "LIMA",
        distrito: ep0.distrito_procedencia || "SAN MARTIN DE PORRES",
        telefonoContacto: ep0.celular_familiar_cargo || ep0.telefono || "",
        alergias: ep0.alergias ? [ep0.alergias] : [],
        totalEpisodios: matching.length,
        alertasClinicas: {
          antecedenteSuicida: matching.some(m => String(m.intencionalidad).includes("Suicid") || String(m.intencionalidad).includes("Autoles")),
          tieneAlergiasDocumentadas: Boolean(ep0.alergias && !String(ep0.alergias).toLowerCase().includes("ninguna"))
        },
        episodios: matching.map(m => ({
          case_id: m.case_id || m.id,
          modalidad: m.modalidad || m.tipo_flujo || "Interconsulta",
          tipoModalidad: String(m.modalidad || m.tipo_flujo || "").toLowerCase().includes("tele") ? "teleinterconsulta" : String(m.modalidad || m.tipo_flujo || "").toLowerCase().includes("consultorio") ? "consultorio" : "interconsulta",
          fecha: m.fecha_hora_registro || m.fecha_alta_hospitalaria || m.fecha_hora_atencion,
          agente: m.agente_principal || "No especificado",
          diagnostico: m.diagnostico_1 || "Sin diagnóstico registrado",
          cie10: m.cie10_1 || "",
          severidad: m.pss_descripcion_calculada || (m.pss_grado_calculado !== undefined ? "PSS Grado " + m.pss_grado_calculado : m.severidad || "No evaluada"),
          destino: m.destino_final || m.recomendacion_principal || "Alta médica",
          datosCrudos: m
        }))
      };
    }
  }

  displayDniHistoryResults(dni, perfil);
}

function displayDniHistoryResults(dni, perfil) {
  const panel = document.getElementById("dni_history_panel");
  const listContainer = document.getElementById("dni_records_list");
  const countSpan = document.getElementById("dni_history_count");

  if (!panel || !listContainer) return;

  listContainer.innerHTML = "";
  panel.style.display = "block";

  if (!perfil || !perfil.episodios || perfil.episodios.length === 0) {
    countSpan.textContent = "0 atenciones previas";
    listContainer.innerHTML = `
      <div style="padding: 12px; background:#fff; border:1px dashed #cbd5e1; border-radius:6px; font-size:12.5px; color:#64748b;">
        ℹ️ No se encontraron antecedentes previos para el documento <b>${dni}</b> en hospitalización, teleconsulta ni consultorio.
        Puede ingresar los datos del paciente para registrar su primera consulta ambulatoria.
      </div>
    `;
    const formDni = document.getElementById("dni");
    if (formDni && !formDni.value) formDni.value = dni;
    return;
  }

  countSpan.textContent = `${perfil.totalEpisodios || perfil.episodios.length} atención(es) registrada(s)`;

  // Detectar si estuvo hospitalizado previamente por intoxicación (Interconsulta)
  const episodiosHospital = perfil.episodios.filter(ep => {
    const mod = String(ep.modalidad || "").toLowerCase();
    const tipo = String(ep.tipoModalidad || "").toLowerCase();
    const flujo = String(ep.datosCrudos?.tipo_flujo || "").toLowerCase();
    return tipo === "interconsulta" || mod.includes("interconsulta") || mod.includes("hospital") || flujo.includes("interconsulta");
  });

  if (episodiosHospital.length > 0) {
    const ultHosp = episodiosHospital[0];
    const datosH = ultHosp.datosCrudos || {};
    const fechaH = ultHosp.fecha || datosH.fecha_alta_hospitalaria || datosH.fecha_hora_registro || "Fecha no consignada";
    const agenteH = ultHosp.agente || datosH.agente_principal || "No especificado";
    const dxH = ultHosp.diagnostico || datosH.diagnostico_1 || "Intoxicación aguda previa";
    const cie10H = ultHosp.cie10 || datosH.cie10_1 || "";
    const pssH = datosH.pss_descripcion_calculada || (datosH.pss_grado_calculado !== undefined ? `PSS Grado ${datosH.pss_grado_calculado}` : ultHosp.severidad || "No evaluado");
    const destinoH = ultHosp.destino || datosH.destino_final || "Alta hospitalaria";
    const antidotoH = datosH.nombre_antidoto || (datosH.antidoto_administrado === "Sí" ? "Antídoto administrado" : "No administrado");

    const cardHosp = document.createElement("div");
    cardHosp.className = "hosp-summary-card";
    cardHosp.style.cssText = "background:#f0f4f9; border:2px solid #d7dfeb; border-left:6px solid #17365d; border-radius:8px; padding:14px; margin-bottom:12px; box-shadow:0 2px 8px rgba(23,54,93,0.12);";
    cardHosp.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:8px;">
        <div>
          <div style="font-weight:800; color:#17365d; font-size:14px; display:flex; align-items:center; gap:6px;">
            🏥 ANTECEDENTE DE HOSPITALIZACIÓN PREVIA (INTERCONSULTA) ENCONTRADO
          </div>
          <div style="margin-top:6px; font-size:12.5px; color:#1e293b; line-height:1.5;">
            • <b>Última Alta / Atención:</b> ${fechaH.replace('T', ' ')} | <b>Destino:</b> <b>${destinoH}</b><br>
            • <b>Agente Causal:</b> <span style="color:#17365d; font-weight:800;">${agenteH}</span> — ${dxH} ${cie10H ? '['+cie10H+']' : ''}<br>
            • <b>Escala PSS al egreso (Poisoning Severity Score):</b> <span style="background:#fee2e2; color:#b91c1c; font-weight:800; padding:2px 8px; border-radius:4px; border:1px solid #fca5a5;">${pssH}</span><br>
            • <b>Antídotos recibidos:</b> ${antidotoH} | <b>Alergias:</b> <span style="color:${perfil.alergias?.length ? '#b91c1c':'#15803d'}; font-weight:700;">${perfil.alergias?.join(', ') || 'Ninguna conocida'}</span>
          </div>
        </div>
        <div>
          <button type="button" class="btn-primary-ce" id="btn_importar_alta_hosp" style="font-size:12.5px; padding:7px 14px;">
            ⚡ Importar Datos y Evolución al Consultorio
          </button>
        </div>
      </div>
    `;

    cardHosp.querySelector("#btn_importar_alta_hosp").addEventListener("click", () => {
      aplicarDatosHospitalizacionAlFormulario(perfil, ultHosp);
    });

    listContainer.appendChild(cardHosp);

    if (!document.getElementById("nombre_paciente")?.value) {
      aplicarDatosHospitalizacionAlFormulario(perfil, ultHosp, false);
    }
  }

  // Desplegar la lista de todos los episodios históricos (Línea de tiempo)
  perfil.episodios.forEach((rec, idx) => {
    const flujo = rec.tipoModalidad === "nota_evolucion" ? "Nota de Evolución" : rec.tipoModalidad === "teleinterconsulta" ? "Teleinterconsulta" : rec.tipoModalidad === "consultorio" ? "Consultorio externo" : "Interconsulta Hospitalaria";
    const fecha = rec.fecha || "Fecha no registrada";
    const agente = rec.agente || "No especificado";
    const cie = rec.cie10 || "";
    const pssOSev = rec.severidad || "No evaluada";

    const item = document.createElement("div");
    item.className = "dni-record-item";
    item.innerHTML = `
      <div class="dni-record-details">
        <span class="badge-flow ${rec.tipoModalidad === 'teleinterconsulta' ? 'remote' : rec.tipoModalidad === 'consultorio' ? 'outpatient' : 'hospital'}">${flujo}</span>
        <b>${perfil.nombreCompleto}</b> — <span style="color:#17365d; font-weight:700;">${agente} ${cie ? '('+cie+')' : ''}</span>
        <div style="color:#64748b; margin-top:3px; font-size:11.5px;">
          📅 ${fecha.replace('T', ' ')} | PSS/Severidad: <b style="color:#b91c1c;">${pssOSev}</b> | Destino: <b>${rec.destino || 'En seguimiento'}</b>
        </div>
      </div>
      <div>
        <button type="button" class="btn-import-record" data-idx="${idx}">
          Cargar este episodio
        </button>
      </div>
    `;

    item.querySelector(".btn-import-record").addEventListener("click", () => {
      aplicarDatosHospitalizacionAlFormulario(perfil, rec);
    });

    listContainer.appendChild(item);
  });
}

function aplicarDatosHospitalizacionAlFormulario(perfil, episodio, mostrarAlerta = true) {
  const d = episodio.datosCrudos || {};
  const fechaAlta = episodio.fecha || d.fecha_alta_hospitalaria || d.fecha_hora_registro || "";
  const agente = episodio.agente || d.agente_principal || "";
  const dx = episodio.diagnostico || d.diagnostico_1 || "";
  const cie = episodio.cie10 || d.cie10_1 || "";
  const pss = d.pss_descripcion_calculada || (d.pss_grado_calculado !== undefined ? `PSS Grado ${d.pss_grado_calculado}` : episodio.severidad || "No evaluado");
  const destino = episodio.destino || d.destino_final || "Alta hospitalaria";
  const alergiasTxt = perfil.alergias?.length ? perfil.alergias.join(", ") : (d.alergias || "Ninguna conocida");

  // Autocompletar datos filiatorios
  setVal("dni", perfil.documento || d.dni || d.dni_paciente);
  setVal("historia_clinica", d.historia_clinica || perfil.documento);
  setVal("nombre_paciente", perfil.nombreCompleto || d.nombre_paciente);
  setVal("edad", perfil.edad || d.edad_anios || d.edad);
  setVal("sexo", perfil.sexo || d.sexo || "Femenino");
  setVal("telefono", perfil.telefonoContacto || d.telefono || "");
  setVal("departamento", perfil.departamento || d.region || "LIMA");
  setVal("provincia", perfil.provincia || d.provincia_procedencia || "LIMA");
  setVal("distrito", perfil.distrito || d.distrito_procedencia || "SAN MARTIN DE PORRES");
  setVal("direccion", d.direccion || "");
  setVal("procedencia_tipo", "Alta de Hospitalización HNCH");

  // Activar modo Control / Cita Sucesiva
  setVal("tipo_atencion_ce", "Control / Cita Sucesiva");
  const boxEv = document.getElementById("box_evolucion_adherencia");
  if (boxEv) boxEv.style.display = "block";

  setVal("numero_cita", "Control post-alta hospitalaria");
  setVal("tipo_consulta_ce", "Secuela de intoxicación aguda");

  // Agente y exposición
  if (agente) setVal("agente_principal", agente);
  if (d.grupo_toxico) setVal("grupo_toxico", d.grupo_toxico);
  if (d.via || d.via_exposicion) setVal("via_exposicion", d.via || d.via_exposicion);

  // Alergias
  setVal("alergias", alergiasTxt);
  checkAllergyWarning(alergiasTxt);

  // Antecedentes patológicos
  if (d.antecedentes_patologicos || d.comorbilidades || d.antecedentes_medicos) {
    setVal("antecedentes_medicos", d.antecedentes_patologicos || d.comorbilidades || d.antecedentes_medicos);
  }

  // Registro de intoxicación aguda previa y PSS al egreso
  setVal("antecedente_intoxicacion_aguda", "Sí");
  const resumenAlta = `Alta previa de Interconsulta Hospitalaria (${fechaAlta.replace('T', ' ')}). Agente causal: ${agente}. PSS al egreso: ${pss}. Diagnóstico: ${dx} [${cie}]. Destino: ${destino}. Antídotos: ${d.nombre_antidoto || 'Ninguno'}.`;
  setVal("detalle_intoxicacion_aguda", resumenAlta);

  // Evolución y adherencia
  const evInicial = `Paciente acude a control ambulatorio tras alta hospitalaria del ${fechaAlta.slice(0,10)}. Presentó intoxicación aguda por ${agente} con PSS: ${pss}. Actualmente en seguimiento de resolución de secuelas neurológicas/hepáticas y tolerancia terapéutica.`;
  setVal("evolucion_adherencia_ce", evInicial);

  // Comparativa evolutiva previa
  const compTxt = `Control post-alta hospitalaria. Intoxicación previa por ${agente} documentada el ${fechaAlta.slice(0,10)} con severidad ${pss}. ${d.resultado_dosaje_ce ? 'Dosaje previo en hospitalización: ' + d.resultado_dosaje_ce : ''}`;
  setVal("comparativa_previos", compTxt);

  // Antecedente suicida
  if (perfil.alertasClinicas?.antecedenteSuicida || d.intencionalidad === "Autolesión/suicida" || d.intencionalidad === "Suicida") {
    setVal("antecedente_autolesion", "Sí");
    setSadCheckbox("sad_prev_attempt", true);
  }

  // Recalcular escalas
  calculateImc();
  calculateSadPersons();
  unsavedChanges = true;

  if (mostrarAlerta) {
    alert(`✓ Datos de alta hospitalaria y PSS (${pss}) de ${perfil.nombreCompleto} autocompletados con éxito en la consulta ambulatoria.`);
    switchTab("tab-identificacion");
  }
}

function setVal(id, value) {
  const el = document.getElementById(id);
  if (el && value !== undefined && value !== null) {
    el.value = value;
    currentCase[id] = value;
  }
}

// ==========================================================================
// CÁLCULO DE IMC AUTOMATIZADO Y EN VIVO CON CLASIFICACIÓN NUTRICIONAL EXACTA
// Bajo peso (<18.5), Normal (18.5-24.9), Sobrepeso (25-29.9), Obesidad (>=30)
// ==========================================================================
function setupImcCalculators() {
  const pesoInput = document.getElementById("peso_kg");
  const tallaInput = document.getElementById("talla_cm");

  if (pesoInput) {
    pesoInput.addEventListener("input", calculateImc);
    pesoInput.addEventListener("change", calculateImc);
  }
  if (tallaInput) {
    tallaInput.addEventListener("input", calculateImc);
    tallaInput.addEventListener("change", calculateImc);
  }
}

function calculateImc() {
  const peso = parseFloat(document.getElementById("peso_kg")?.value);
  const tallaRaw = parseFloat(document.getElementById("talla_cm")?.value);

  const displayVal = document.getElementById("imc_display_val");
  const badgeCat = document.getElementById("imc_badge_cat");
  const adviceText = document.getElementById("imc_clinical_advice");

  if (!peso || !tallaRaw || peso <= 0 || tallaRaw <= 0) {
    if (displayVal) displayVal.textContent = "--.--";
    if (badgeCat) {
      badgeCat.className = "imc-badge-cat";
      badgeCat.textContent = "Sin datos de somatometría";
      badgeCat.style.background = "#f1f5f9";
      badgeCat.style.color = "#64748b";
    }
    if (adviceText) adviceText.textContent = "Ingrese el peso (kg) y la talla (cm) del paciente para calcular automáticamente el Índice de Masa Corporal y la clasificación nutricional.";
    currentCase.imc_calculado = "";
    currentCase.imc_categoria = "";
    return;
  }

  // Si la talla se ingresó en cm (>3), convertir a metros; si se ingresó en metros (<3), usarla directamente
  const tallaM = tallaRaw > 3.0 ? tallaRaw / 100.0 : tallaRaw;
  const imcCalculado = Math.round((peso / (tallaM * tallaM)) * 10) / 10;
  const imcFixed = imcCalculado.toFixed(1);

  if (displayVal) displayVal.textContent = imcFixed;
  currentCase.imc_calculado = imcFixed;

  let categoria = "";
  let badgeClass = "";
  let consejo = "";

  // Clasificación nutricional biométrica según requerimientos Fase 2
  if (imcCalculado < 18.5) {
    categoria = "Bajo peso (<18.5)";
    badgeClass = "imc-cat-bajo";
    consejo = "⚠️ Bajo peso. Precaución con fármacos hepatotóxicos y depleción de glutatión (ej. paracetamol). Evaluar hipoproteinemia para tóxicos con alta unión proteica.";
  } else if (imcCalculado >= 18.5 && imcCalculado < 25.0) {
    categoria = "Normal (18.5-24.9)";
    badgeClass = "imc-cat-normal";
    consejo = "✓ Estado nutricional normal (Eutrófico). Dosificación farmacológica y quelante estándar según peso real del paciente.";
  } else if (imcCalculado >= 25.0 && imcCalculado < 30.0) {
    categoria = "Sobrepeso (25-29.9)";
    badgeClass = "imc-cat-sobrepeso";
    consejo = "ℹ️ Sobrepeso (Pre-obesidad). En intoxicaciones por xenobióticos lipofílicos (plaguicidas organoclorados, solventes), considerar mayor volumen de distribución.";
  } else {
    categoria = "Obesidad (>=30)";
    badgeClass = imcCalculado >= 40.0 ? "imc-cat-ob3" : imcCalculado >= 35.0 ? "imc-cat-ob2" : "imc-cat-ob1";
    consejo = "🛑 Obesidad. Depósito y liberación retardada de tóxicos lipofílicos en tejido adiposo. Ajustar dosis de quelantes orales según peso magro y vigilar función renal.";
  }

  if (badgeCat) {
    badgeCat.className = `imc-badge-cat ${badgeClass}`;
    badgeCat.textContent = `${categoria} — IMC: ${imcFixed} kg/m²`;
  }
  if (adviceText) adviceText.textContent = consejo;
  currentCase.imc_categoria = categoria;
}

// ==========================================================================
// ESCALA MÉDICA SAD PERSONS (SEGUIMIENTO AMBULATORIO TOXICOLÓGICO-PSIQUIÁTRICO)
// ==========================================================================
const SAD_FACTORS = [
  { id: "sad_sex_male", label: "S — Sexo masculino", desc: "Varón (+1)" },
  { id: "sad_age", label: "A — Edad de riesgo", desc: "< 19 años o > 45 años (+1)" },
  { id: "sad_depression", label: "D — Depresión / Desesperanza", desc: "Presencia clínica de ánimo deprimido persistente (+1)" },
  { id: "sad_prev_attempt", label: "P — Intento previo de suicidio", desc: "Antecedente de intoxicación o gesto autolesivo previo (+1)" },
  { id: "sad_ethanol", label: "E — Abuso de alcohol o sustancias", desc: "Consumo problemático reciente o activo (+1)" },
  { id: "sad_rational_loss", label: "R — Pérdida de pensamiento racional", desc: "Psicosis, ideas delirantes o deterioro cognitivo (+1)" },
  { id: "sad_support_lacking", label: "S — Carencia de soporte social", desc: "Aislamiento, vive solo o sin red de apoyo (+1)" },
  { id: "sad_organized_plan", label: "O — Plan estructurado / letal", desc: "Planificación explícita de autolesión o acceso a tóxicos (+1)" },
  { id: "sad_no_spouse", label: "N — Sin cónyuge / pareja estable", desc: "Soltero(a), divorciado(a) o viudo(a) (+1)" },
  { id: "sad_sickness", label: "S — Enfermedad somática crónica", desc: "Patología médica crónica dolorosa o incapacitante (+1)" }
];

function setupSadPersons() {
  const container = document.getElementById("sad_persons_items_container");
  if (!container) return;

  container.innerHTML = "";

  SAD_FACTORS.forEach(factor => {
    const row = document.createElement("div");
    row.className = "sad-item-row";
    row.innerHTML = `
      <div style="display:flex; align-items:center;">
        <span class="sad-letter-badge">${factor.label.charAt(0)}</span>
        <div>
          <span class="sad-label-text">${factor.label}</span>
          <span class="sad-label-desc">${factor.desc}</span>
        </div>
      </div>
      <label class="sad-switch">
        <input type="checkbox" id="${factor.id}">
        <span class="sad-slider"></span>
      </label>
    `;

    row.querySelector("input").addEventListener("change", () => {
      calculateSadPersons();
    });

    container.appendChild(row);
  });

  const sexoSelect = document.getElementById("sexo");
  const edadInput = document.getElementById("edad");

  if (sexoSelect) {
    sexoSelect.addEventListener("change", () => {
      const isMale = sexoSelect.value === "Masculino";
      setSadCheckbox("sad_sex_male", isMale);
      calculateSadPersons();
    });
  }

  if (edadInput) {
    edadInput.addEventListener("input", () => {
      const edad = parseInt(edadInput.value, 10);
      const isRiskAge = !isNaN(edad) && (edad < 19 || edad > 45);
      setSadCheckbox("sad_age", isRiskAge);
      calculateSadPersons();
    });
  }
}

function setSadCheckbox(id, checked) {
  const cb = document.getElementById(id);
  if (cb) cb.checked = checked;
}

function calculateSadPersons() {
  let score = 0;
  SAD_FACTORS.forEach(factor => {
    const cb = document.getElementById(factor.id);
    if (cb && cb.checked) {
      score++;
      currentCase[factor.id] = 1;
    } else {
      currentCase[factor.id] = 0;
    }
  });

  currentCase.sad_score = score;

  const scoreDisplay = document.getElementById("sad_score_display");
  const riskBadge = document.getElementById("sad_risk_badge");
  const guidanceText = document.getElementById("sad_guidance_text");
  const alertaEl = document.getElementById("alertaSadCriticoCE");

  if (scoreDisplay) scoreDisplay.textContent = `${score} / 10 puntos`;

  let riskLevel = "";
  let badgeClass = "";
  let guidance = "";

  if (score <= 2) {
    riskLevel = "Riesgo Leve";
    badgeClass = "sad-risk-bajo";
    guidance = "Manejo ambulatorio seguro. Mantener cita de control toxicológico programado y apoyo familiar. Reforzar adherencia y restricción preventiva de tóxicos domésticos.";
    if (alertaEl) {
      alertaEl.style.display = "none";
      alertaEl.innerHTML = "";
    }
  } else if (score >= 3 && score <= 4) {
    riskLevel = "Riesgo Moderado";
    badgeClass = "sad-risk-moderado";
    guidance = "Consulta ambulatoria especializada prioritaria con Psiquiatría / Salud Mental. Contención familiar estricta; delegar a un adulto responsable la custodia de todos los medicamentos en el hogar.";
    if (alertaEl) {
      alertaEl.style.display = "none";
      alertaEl.innerHTML = "";
    }
  } else if (score >= 5 && score <= 6) {
    riskLevel = "Riesgo Alto";
    badgeClass = "sad-risk-alto";
    guidance = "Riesgo significativo de repetición. Se recomienda interconsulta urgente o derivación inmediata a Emergencia Psiquiátrica. No dejar solo al paciente (acompañamiento 1:1).";
    if (alertaEl) {
      alertaEl.innerHTML = `
        <div style="display:flex;align-items:flex-start;gap:12px;">
          <span style="font-size:26px;line-height:1">🚨</span>
          <div>
            <div style="font-size:13.5px;font-weight:800;color:#991b1b;margin-bottom:4px;">
              🚨 ALERTA SAD PERSONS ALTO (${score}/10 PUNTOS): Riesgo Suicida Significativo
            </div>
            <div style="font-size:12px;color:#7f1d1d;line-height:1.4">
              <b>Conducta Obligatoria:</b> Solicitar Interconsulta Presencial urgente a Psiquiatría / Salud Mental. Mantener supervisión médica y de enfermería/familiar continua 1:1. Retiro estricto de psicofármacos y elementos lesivos en el hogar.
            </div>
          </div>
        </div>
      `;
      alertaEl.style.display = "block";
    }
  } else {
    riskLevel = "Riesgo Muy Alto / Crítico";
    badgeClass = "sad-risk-critico";
    guidance = "EMERGENCIA PSIQUIÁTRICA: Criterio de internamiento psiquiátrico inmediato y acompañamiento permanente 24 horas. Retiro total de sustancias tóxicas, objetos cortantes y fármacos.";
    if (alertaEl) {
      alertaEl.innerHTML = `
        <div style="display:flex;align-items:flex-start;gap:12px;">
          <span style="font-size:26px;line-height:1">🚨</span>
          <div>
            <div style="font-size:13.5px;font-weight:800;color:#991b1b;margin-bottom:4px;">
              🚨 ALERTA CRÍTICA SUICIDA (${score}/10 PUNTOS): Criterio de Vigilancia Continua 24h
            </div>
            <div style="font-size:12px;color:#7f1d1d;line-height:1.4">
              <b>Emergencia Psiquiátrica Inmediata:</b> Requiere acompañamiento presencial permanente 24 horas y pase inmediato a servicio de Emergencia Psiquiátrica bajo custodia. No dejar solo al paciente bajo ninguna circunstancia.
            </div>
          </div>
        </div>
      `;
      alertaEl.style.display = "block";
    }
  }

  currentCase.sad_risk_level = riskLevel;
  currentCase.sad_clinical_guidance = guidance;

  if (riskBadge) {
    riskBadge.className = `sad-risk-badge ${badgeClass}`;
    riskBadge.textContent = `${riskLevel} (${score} pts)`;
  }
  if (guidanceText) guidanceText.textContent = guidance;
}

// ==========================================================================
// AUTOCOMPLETADO CIE-10 MEDIANTE EL CATÁLOGO COMPARTIDO (catalogo_cie10.js)
// ==========================================================================
function setupCie10Autocomplete() {
  setupCieBidirectionalCE("dx_principal", "cie10_principal", "dx_principal_dropdown", "cie10_principal_dropdown");
  setupCieBidirectionalCE("dx_secundario", "cie10_secundario", "dx_secundario_dropdown", "cie10_secundario_dropdown");
}

function setupCieBidirectionalCE(titleId, codeId, dropTitleId, dropCodeId) {
  const titleInput = document.getElementById(titleId);
  const codeInput = document.getElementById(codeId);
  const dropTitle = document.getElementById(dropTitleId);
  const dropCode = document.getElementById(dropCodeId);
  if (!titleInput || !codeInput) return;

  function renderDropdown(dropEl, hits) {
    if (!dropEl) return;
    if (!hits || !hits.length) {
      dropEl.style.display = "none";
      dropEl.innerHTML = "";
      return;
    }
    dropEl.innerHTML = hits.map(h => {
      const nom = h.title || h.name || "";
      return '<div class="cie-autocomplete-item" data-code="' + h.code + '" data-title="' + nom + '">' +
        '<span class="cie-autocomplete-code">' + h.code + '</span>' +
        '<span class="cie-autocomplete-desc">' + nom + '</span>' +
      '</div>';
    }).join("");
    dropEl.style.display = "block";
  }

  titleInput.addEventListener("input", () => {
    const val = titleInput.value.trim();
    if (val.length < 1) {
      if (dropTitle) dropTitle.style.display = "none";
      return;
    }
    const hits = (typeof CatalogoCIE10 !== "undefined" && typeof CatalogoCIE10.buscar === "function")
      ? CatalogoCIE10.buscar(val, 12)
      : [];
    renderDropdown(dropTitle, hits);
  });

  if (dropTitle) {
    dropTitle.addEventListener("click", e => {
      const item = e.target.closest(".cie-autocomplete-item");
      if (!item) return;
      titleInput.value = item.dataset.title;
      codeInput.value = item.dataset.code;
      dropTitle.style.display = "none";
    });
  }

  codeInput.addEventListener("input", () => {
    const val = codeInput.value.trim();
    if (val.length < 1) {
      if (dropCode) dropCode.style.display = "none";
      return;
    }
    const hits = (typeof CatalogoCIE10 !== "undefined" && typeof CatalogoCIE10.buscar === "function")
      ? CatalogoCIE10.buscar(val, 12)
      : [];
    renderDropdown(dropCode, hits);

    if (typeof CatalogoCIE10 !== "undefined" && typeof CatalogoCIE10.obtenerPorCodigo === "function") {
      const exact = CatalogoCIE10.obtenerPorCodigo(val);
      if (exact) titleInput.value = exact.title || exact.name;
    }
  });

  if (dropCode) {
    dropCode.addEventListener("click", e => {
      const item = e.target.closest(".cie-autocomplete-item");
      if (!item) return;
      codeInput.value = item.dataset.code;
      titleInput.value = item.dataset.title;
      dropCode.style.display = "none";
    });
  }

  document.addEventListener("click", e => {
    if (!titleInput.contains(e.target) && (!dropTitle || !dropTitle.contains(e.target))) {
      if (dropTitle) dropTitle.style.display = "none";
    }
    if (!codeInput.contains(e.target) && (!dropCode || !dropCode.contains(e.target))) {
      if (dropCode) dropCode.style.display = "none";
    }
  });
}

// ==========================================================================
// SECCIÓN DE ÓRDENES DE CONTROL TOXICOLÓGICO Y PRÓXIMA CITA
// ==========================================================================
const ORDENES_RAPIDAS_CONFIG = [
  { id: "orden_perfil_hepatico", label: "Perfil Hepático (TGO, TGP, Bilirrubinas)" },
  { id: "orden_funcion_renal", label: "Función Renal (Urea, Creatinina)" },
  { id: "orden_colinesterasa", label: "Actividad de Colinesterasa Sérica/Eritrocitaria" },
  { id: "orden_metales_pesados", label: "Dosaje de Metales Pesados en Sangre/Orina (Plomo, Mercurio, Arsénico)" },
  { id: "orden_salud_mental", label: "Interconsulta de Control a Salud Mental / Psiquiatría" }
];

function setupOrdenesControlListeners() {
  ORDENES_RAPIDAS_CONFIG.forEach(item => {
    const el = document.getElementById(item.id);
    if (el) {
      el.addEventListener("change", () => {
        currentCase[item.id] = el.checked;
        actualizarTextoOrdenesConsolidado();
      });
    }
  });
}

function actualizarTextoOrdenesConsolidado() {
  const marcadas = [];
  ORDENES_RAPIDAS_CONFIG.forEach(item => {
    const el = document.getElementById(item.id);
    if (el && el.checked) {
      marcadas.push(`• ${item.label}`);
    }
  });

  const txt = document.getElementById("examenes_solicitados_control");
  if (txt) {
    txt.value = marcadas.join("\n");
    currentCase.examenes_solicitados_control = txt.value;
  }
}

function setupProximaCitaDefaults() {
  const dateInput = document.getElementById("proxima_cita_fecha");
  const intervalSel = document.getElementById("proxima_cita_intervalo");

  if (dateInput && !dateInput.value) {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    dateInput.value = d.toISOString().slice(0, 10);
    currentCase.proxima_cita_fecha = dateInput.value;
  }

  if (intervalSel) {
    intervalSel.addEventListener("change", () => {
      const days = intervalSel.value.includes("15") ? 15 : intervalSel.value.includes("30") ? 30 : intervalSel.value.includes("60") ? 60 : intervalSel.value.includes("90") ? 90 : intervalSel.value.includes("180") ? 180 : 30;
      const d = new Date();
      d.setDate(d.getDate() + days);
      if (dateInput) {
        dateInput.value = d.toISOString().slice(0, 10);
        currentCase.proxima_cita_fecha = dateInput.value;
      }
    });
  }

  if (dateInput) {
    dateInput.addEventListener("change", () => {
      currentCase.proxima_cita_fecha = dateInput.value;
    });
  }
}

// ==========================================================================
// GENERACIÓN INTELIGENTE DE PLANTILLAS Y NOTAS CLÍNICAS
// ==========================================================================
function setupDraftGenerators() {
  const btnGenAnalisis = document.getElementById("btn_generar_analisis");
  if (btnGenAnalisis) {
    btnGenAnalisis.addEventListener("click", generateClinicalAnalysisDraft);
  }

  const btnGenPlan = document.getElementById("btn_generar_plan_ce");
  if (btnGenPlan) {
    btnGenPlan.addEventListener("click", generatePlanDraft);
  }
}

function generateClinicalAnalysisDraft() {
  const c = getFormData();
  let draft = `PACIENTE DE ${c.edad || 'XX'} AÑOS, SEXO ${c.sexo?.toUpperCase() || ''}, EVALUADO(A) EN CONSULTORIO EXTERNO DE TOXICOLOGÍA.\n`;
  draft += `MODALIDAD: ${c.tipo_atencion_ce?.toUpperCase() || 'CONSULTA AMBULATORIA'} (${c.numero_cita || '1ra Consulta'}).\n\n`;

  if (c.tipo_atencion_ce === "Control / Cita Sucesiva" && c.evolucion_adherencia_ce) {
    draft += `1. EVOLUCIÓN Y ADHERENCIA DESDE ÚLTIMA CITA:\n`;
    draft += `${c.evolucion_adherencia_ce}\n\n`;
  }

  draft += `2. MOTIVO Y CONTEXTO DE EXPOSICIÓN:\n`;
  draft += `- Enfoque clínico: ${c.tipo_consulta_ce}.\n`;
  draft += `- Agente principal: ${c.agente_principal || 'No especificado'} (${c.grupo_toxico || ''}), vía ${c.via_exposicion || 'inhalatoria'}.\n`;
  if (c.empresa_laboral || c.puesto_trabajo) {
    draft += `- Entorno ocupacional: ${c.empresa_laboral || 'Empresa particular'}, puesto: ${c.puesto_trabajo || 'Operario'} (${c.tareas_especificas || ''}). Tiempo de exposición: ${c.tiempo_exposicion || 'No precisado'}.\n`;
    draft += `- Condiciones ambientales: Ventilación ${c.ventilacion_lugar || 'deficiente'}, uso de EPP: ${c.uso_epp || 'No usa'}.\n`;
  }

  draft += `\n3. SOMATOMETRÍA, IMC Y ESTADO CLÍNICO ACTUAL:\n`;
  draft += `- PA: ${c.pas || '--'}/${c.pad || '--'} mmHg | FC: ${c.fc || '--'} lpm | FR: ${c.fr || '--'} rpm | SatO2: ${c.spo2 || '--'}% | Temp: ${c.temp || '--'} °C.\n`;
  draft += `- Peso: ${c.peso_kg || '--'} kg | Talla: ${c.talla_cm || '--'} cm | IMC: ${c.imc_calculado || '--'} kg/m² (${c.imc_categoria || 'Normal (18.5-24.9)'}).\n`;
  if (c.examen_general || c.examen_piel_faneras || c.examen_neurologico) {
    draft += `- Hallazgos del examen ambulatorio: Piel/faneras: ${c.examen_piel_faneras || 'Sin lesiones específicas'}. Neurológico: ${c.examen_neurologico || 'Orientado, sin focalización ni temblor'}.\n`;
  }

  if (c.sad_score > 0 || c.antecedente_autolesion === "Sí") {
    draft += `\n4. SEGUIMIENTO TOXICOLÓGICO-PSIQUIÁTRICO (ESCALA SAD PERSONS):\n`;
    draft += `- Puntaje: ${c.sad_score}/10 puntos -> Estratificación: ${c.sad_risk_level?.toUpperCase()}.\n`;
    draft += `- Conducta de seguridad: ${c.sad_clinical_guidance}.\n`;
  }

  draft += `\n5. LABORATORIO DE CONTROL:\n`;
  if (c.plomo_sangre) draft += `- Plomo en sangre (Pb-S): ${c.plomo_sangre} µg/dL.\n`;
  if (c.mercurio_orina_sangre) draft += `- Mercurio: ${c.mercurio_orina_sangre}.\n`;
  if (c.arsenico_orina) draft += `- Arsénico en orina: ${c.arsenico_orina}.\n`;
  if (c.colinesterasa_serica) draft += `- Colinesterasa: ${c.colinesterasa_serica} U/L.\n`;
  if (c.comparativa_previos) draft += `- Antecedentes y comparativa con altas previas: ${c.comparativa_previos}.\n`;

  draft += `\nCONCLUSIÓN: Cuadro clínico compatible con ${c.dx_principal || 'exposición toxicológica en seguimiento ambulatorio'}. Se definen órdenes de control y plan de vigilancia periódica.`;

  const txtArea = document.getElementById("analisis_toxicologico");
  if (txtArea) {
    txtArea.value = draft;
    currentCase.analisis_toxicologico = draft;
    unsavedChanges = true;
  }
}

function generatePlanDraft() {
  const c = getFormData();
  let plan = `1. MEDIDAS GENERALES Y DE PROTECCIÓN:\n`;
  if (c.tipo_consulta_ce.includes("ocupacional") || c.puesto_trabajo) {
    plan += `- Recomendación de alejamiento temporal o reubicación del puesto con exposición directa a ${c.agente_principal || 'tóxicos'}.\n`;
    plan += `- Implementación estricta de Equipos de Protección Personal (EPP) certificados (mascarilla con filtros para vapores/humos metálicos, guantes de nitrilo/neopreno).\n`;
    plan += `- Medidas de higiene ocupacional: lavado profuso de manos y rostro antes de ingerir alimentos; prohibido comer en el área de trabajo; cambio de ropa al finalizar la jornada.\n`;
  } else {
    plan += `- Evitar re-exposición ambiental o domiciliaria a la fuente sospechosa.\n`;
    plan += `- Hidratación adecuada y dieta balanceada rica en antioxidantes, calcio y hierro.\n`;
  }

  plan += `\n2. TERAPÉUTICA ESPECÍFICA:\n`;
  if (c.agente_principal.toLowerCase().includes("plomo")) {
    plan += `- Si Pb-S amerita quelación ambulatoria: evaluación para succímero (DMSA) vía oral según protocolo CIAT-HNCH.\n`;
    plan += `- Suplementación con sulfato ferroso y sales de calcio según analítica hematológica.\n`;
  } else {
    plan += `- Tratamiento sintomático y de soporte orgánico individualizado.\n`;
  }

  plan += `\n3. ÓRDENES DE EXÁMENES AUXILIARES DE CONTROL SOLICITADAS:\n`;
  if (c.examenes_solicitados_control) {
    plan += `${c.examenes_solicitados_control}\n`;
  } else {
    plan += `- Dosaje seriado de ${c.agente_principal || 'control toxicológico'}.\n- Hemograma completo, función renal y perfil hepático.\n`;
  }

  const txtPlan = document.getElementById("plan_terapeutico");
  if (txtPlan) {
    txtPlan.value = plan;
    currentCase.plan_terapeutico = plan;
    unsavedChanges = true;
  }
}

// ==========================================================================
// VALIDACIONES Y ALERTAS CLÍNICAS (ALERGIAS)
// ==========================================================================
function setupFormListeners() {
  const form = document.getElementById("ce_form");
  if (form) {
    form.addEventListener("input", (e) => {
      unsavedChanges = true;
      if (e.target.id === "alergias") {
        checkAllergyWarning(e.target.value);
      }
    });
  }

  const saveBtn = document.getElementById("btn_guardar_caso");
  if (saveBtn) {
    saveBtn.addEventListener("click", saveConsultationCase);
  }
}

function checkAllergyWarning(allergyText) {
  const alertBox = document.getElementById("allergy_warning_box");
  if (!alertBox) return;

  if (allergyText && allergyText.trim() !== "" && !allergyText.toLowerCase().includes("ninguna")) {
    alertBox.style.display = "flex";
    alertBox.innerHTML = `⚠️ <b>ALERTA DE SEGURIDAD TOXICOLÓGICA:</b> El paciente presenta alergias registradas: <u>${allergyText}</u>. Verificar interacciones antes de prescribir fármacos o quelantes.`;
  } else {
    alertBox.style.display = "none";
  }
}

function getFormData() {
  const inputs = document.querySelectorAll("#ce_form input, #ce_form select, #ce_form textarea");
  inputs.forEach(el => {
    if (el.id && !el.id.startsWith("sad_")) {
      if (el.type === "checkbox") {
        currentCase[el.id] = el.checked;
      } else {
        currentCase[el.id] = el.value;
      }
    }
  });

  SAD_FACTORS.forEach(f => {
    const cb = document.getElementById(f.id);
    currentCase[f.id] = cb && cb.checked ? 1 : 0;
  });

  currentCase.medico_solicitante = document.getElementById("medico_solicitante")?.value || "";

  return currentCase;
}

// ==========================================================================
// SESIÓN Y TRAZABILIDAD AUDITORÍA
// ==========================================================================
function obtenerSesionAuditoria() {
  let sesion = null;
  if (typeof Autenticacion !== "undefined" && typeof Autenticacion.obtenerSesionActual === "function") {
    try {
      sesion = Autenticacion.obtenerSesionActual();
    } catch (e) {
      console.warn("Error leyendo sesión desde Autenticacion:", e);
    }
  }
  if (!sesion) {
    try {
      const raw = localStorage.getItem("HNCH_TOX_ACTIVE_SESSION") ||
                  sessionStorage.getItem("HNCH_ACTIVE_SESSION") ||
                  localStorage.getItem("HNCH_ACTIVE_SESSION");
      if (raw) sesion = JSON.parse(raw);
    } catch (e) {}
  }
  return sesion;
}

function esUsuarioAdmin() {
  const sesion = obtenerSesionAuditoria();
  if (!sesion) return false;
  const rol = String(sesion.role || sesion.rol || "").toLowerCase();
  const usr = String(sesion.username || sesion.usuario || "").toLowerCase();
  return rol === "admin" || usr === "admin";
}

// ==========================================================================
// GUARDADO DE CASOS EN LA CAPA UNIFICADA (MotorAlmacenamiento)
// ==========================================================================
function saveConsultationCase(silencioso = false) {
  const c = getFormData();

  if (!c.nombre_paciente || !c.dni) {
    alert("Por favor, consigne al menos el Nombre del Paciente y el DNI antes de guardar.");
    switchTab("tab-identificacion");
    document.getElementById("nombre_paciente")?.focus();
    return false;
  }

  if (!c.medico_evaluador || c.medico_evaluador.trim() === "") {
    switchTab("tab-identificacion");
    const selMed = document.getElementById("medico_evaluador");
    if (selMed) {
      selMed.classList.add("input-validation-error");
      selMed.focus();
      selMed.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return false;
  }

  if (!c.medico_solicitante || c.medico_solicitante.trim() === "") {
    switchTab("tab-identificacion");
    const selSol = document.getElementById("medico_solicitante");
    if (selSol) {
      selSol.classList.add("input-validation-error");
      selSol.focus();
      selSol.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return false;
  }

  if (!c.case_id && !c.id) {
    c.case_id = "HNCH-CE-" + Date.now();
    c.id = c.case_id;
  } else if (!c.case_id && c.id) {
    c.case_id = c.id;
  } else if (c.case_id && !c.id) {
    c.id = c.case_id;
  }

  const esPrimeraConsulta = (c.tipo_atencion_ce || "").includes("Primera") || (c.numero_cita || "").toLowerCase().includes("1ra");
  const modalidadCalculada = esPrimeraConsulta ? "Consultorio externo - primera consulta" : "Consultorio externo - control";

  c.tipo_flujo = "Consultorio externo";
  c.modalidad = modalidadCalculada;
  c.diagnostico_1 = c.dx_principal;
  c.cie10_1 = c.cie10_principal;
  c.certeza_dx_1 = c.certeza_dx_1;
  c.diagnostico_2 = c.dx_secundario;
  c.cie10_2 = c.cie10_secundario;
  c.dni_paciente = c.dni;
  c.edad_anios = c.edad;
  c.region = c.departamento;
  c.provincia_procedencia = c.provincia;
  c.distrito_procedencia = c.distrito;
  c.fecha_hora_registro = c.fecha_hora_atencion || new Date().toISOString();
  c.fecha_ultima_modificacion = new Date().toISOString();

  // Adjuntar trazabilidad y auditoría
  const sesion = obtenerSesionAuditoria();
  c.usuario_registro = (sesion && (sesion.username || sesion.usuario)) ? (sesion.username || sesion.usuario) : (c.usuario_registro || "admin");
  c.nombre_usuario_registro = (sesion && (sesion.nombre || sesion.nombre_completo)) ? (sesion.nombre || sesion.nombre_completo) : (c.nombre_usuario_registro || "Administrador");
  if (!c.fecha_hora_generacion_pdf) {
    c.fecha_hora_generacion_pdf = new Date().toISOString();
  }

  // Guardar en la capa unificada
  let guardadoOk = false;
  if (typeof MotorAlmacenamiento !== "undefined" && typeof MotorAlmacenamiento.guardarCaso === "function") {
    guardadoOk = MotorAlmacenamiento.guardarCaso(c);
  } else {
    try {
      const todos = obtenerTodosLosCasosUnificados();
      const idx = todos.findIndex(x => (x.case_id || x.id) === (c.case_id || c.id));
      if (idx >= 0) {
        todos[idx] = { ...todos[idx], ...c };
      } else {
        todos.unshift(c);
      }
      localStorage.setItem(UNIFIED_STORAGE_KEY, JSON.stringify(todos));
      guardadoOk = true;
    } catch (e) {
      console.error("Error guardando en base unificada:", e);
    }
  }

  unsavedChanges = false;
  if (!silencioso) {
    alert(`✓ Atención de Consultorio Externo guardada exitosamente en la Base de Datos Unificada HNCH.\nID: ${c.case_id}\nModalidad: ${c.modalidad}\nPaciente: ${c.nombre_paciente}`);
  }
  renderCasesTable();
  updateKpiSummary();
  return true;
}

function resetConsultationForm() {
  document.getElementById("ce_form").reset();
  currentCase = {
    id: null,
    case_id: null,
    sad_score: 0,
    sad_risk_level: "Bajo",
    tipo_atencion_ce: "Primera Consulta Toxicológica",
    medico_evaluador: "",
    medico_solicitante: ""
  };
  const selMed = document.getElementById("medico_evaluador");
  if (selMed) selMed.value = "";
  const selSol = document.getElementById("medico_solicitante");
  if (selSol) selSol.value = "";

  const boxEv = document.getElementById("box_evolucion_adherencia");
  if (boxEv) boxEv.style.display = "none";

  initDateTime();
  setupProximaCitaDefaults();
  calculateImc();
  calculateSadPersons();
  checkAllergyWarning("");
  unsavedChanges = false;

  switchTab("tab-identificacion");
}

function renderCasesTable() {
  const tbody = document.getElementById("ce_cases_table_body");
  if (!tbody) return;

  tbody.innerHTML = "";
  const list = obtenerCasosConsultorio();

  const sesion = obtenerSesionAuditoria();
  const esAdmin = esUsuarioAdmin();

  const thAuditoria = document.getElementById("th_auditoria_ce");
  if (thAuditoria) {
    thAuditoria.style.display = esAdmin ? "" : "none";
  }

  if (list.length === 0) {
    const colSpan = esAdmin ? 8 : 7;
    tbody.innerHTML = `<tr><td colspan="${colSpan}" style="text-align:center; padding:20px; color:#64748b;">No hay consultas externas registradas en la bandeja unificada.</td></tr>`;
    return;
  }

  list.forEach(c => {
    const tr = document.createElement("tr");

    const usuarioGen = c.usuario_registro || c.usuario || "admin";
    const nombreGen = c.nombre_usuario_registro || c.nombre_usuario || "Administrador";
    const rawFechaGen = c.fecha_hora_generacion_pdf || c.fecha_hora_registro || c.fecha_hora_atencion;
    
    let fechaGenFormateada = "--";
    if (rawFechaGen) {
      try {
        const d = new Date(rawFechaGen);
        if (!isNaN(d.getTime())) {
          const pad = n => String(n).padStart(2, "0");
          fechaGenFormateada = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
        } else {
          fechaGenFormateada = String(rawFechaGen).replace("T", " ").slice(0, 16);
        }
      } catch (e) {
        fechaGenFormateada = String(rawFechaGen).replace("T", " ").slice(0, 16);
      }
    }

    const celdaAuditoria = esAdmin ? `
      <td>
        <div style="font-size:11px; line-height:1.35; color:#1e293b;">
          <b>Emitido Por:</b> <code style="font-weight:700; color:#17365d;">${usuarioGen}</code><br>
          <span style="color:#64748b;">(${nombreGen})</span><br>
          <span style="font-size:10.5px; color:#0f172a; background:#e2e8f0; padding:2px 6px; border-radius:4px; display:inline-block; margin-top:3px;">
            🕒 el ${fechaGenFormateada}
          </span>
        </div>
      </td>
    ` : "";

    const btnEliminar = esAdmin ? `
      <button class="btn-import-record" style="padding:4px 8px; background:#fef2f2; color:#dc2626; border-color:#fecaca;" onclick="eliminarAtencionConsultorio('${c.case_id || c.id}')" title="Eliminar registro clínico (Solo Administrador)">🗑️</button>
    ` : "";

    tr.innerHTML = `
      <td><b>${c.numero_cita || '1'}</b><br><small style="color:#17365d;">${c.tipo_atencion_ce || 'Consulta'}</small></td>
      <td>${(c.fecha_hora_atencion || c.fecha_hora_registro || '').replace('T', ' ')}</td>
      <td><b>${c.dni || c.dni_paciente || ''}</b></td>
      <td>${c.nombre_paciente || 'Sin nombre'}</td>
      <td><span style="color:#17365d; font-weight:700;">${c.agente_principal || ''}</span></td>
      <td>${c.dx_principal || c.diagnostico_1 || ''} (${c.cie10_principal || c.cie10_1 || ''})</td>
      ${celdaAuditoria}
      <td>
        <button class="btn-import-record" style="padding:4px 8px;" onclick="loadCaseFromTable('${c.case_id || c.id}')">Editar / Ver</button>
        <button class="btn-import-record" style="padding:4px 8px; background:#f0f4f9;" onclick="printCaseDirect('${c.case_id || c.id}')">📄 PDF</button>
        ${btnEliminar}
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function eliminarAtencionConsultorio(caseId) {
  if (!esUsuarioAdmin()) {
    alert("Acceso denegado: Solo los usuarios con rol de Administrador institucional tienen autorización para eliminar atenciones registradas.");
    return;
  }

  const list = obtenerCasosConsultorio();
  const caso = list.find(x => (x.case_id || x.id) === caseId);
  if (!caso) {
    alert("No se encontró el registro seleccionado para eliminación.");
    return;
  }

  const codigo = caso.case_id || caso.id || caseId;
  const paciente = caso.nombre_paciente || "PACIENTE NO ESPECIFICADO";
  const dni = caso.dni || caso.dni_paciente || "S/D";
  const creador = caso.nombre_usuario_registro
    ? `${caso.nombre_usuario_registro} (${caso.usuario_registro || "admin"})`
    : (caso.usuario_registro || "admin");
  const fecha = (caso.fecha_hora_atencion || caso.fecha_hora_registro || "").replace("T", " ");

  const mensaje = `⚠️ CONFIRMACIÓN DETALLADA DE ELIMINACIÓN DE REGISTRO

¿Está seguro de que desea eliminar permanentemente esta atención de Consultorio Externo?

• Código de Atención: ${codigo}
• Paciente: ${paciente} (DNI: ${dni})
• Usuario Creador: ${creador}
• Fecha / Hora: ${fecha}

ADVERTENCIA: Esta acción es irreversible y removerá el registro de la base operativa unificada.`;

  if (!confirm(mensaje)) return;

  if (typeof MotorAlmacenamiento !== "undefined" && typeof MotorAlmacenamiento.eliminarCaso === "function") {
    MotorAlmacenamiento.eliminarCaso(codigo);
  } else {
    try {
      const todos = obtenerTodosLosCasosUnificados();
      const filtrados = todos.filter(x => (x.case_id || x.id) !== codigo);
      localStorage.setItem(UNIFIED_STORAGE_KEY, JSON.stringify(filtrados));
    } catch (e) {
      console.error("Error eliminando caso de la base unificada:", e);
    }
  }

  // Si el formulario actual tiene cargado este caso, limpiarlo
  if (currentCase && (currentCase.case_id === codigo || currentCase.id === codigo)) {
    resetConsultationForm();
  }

  renderCasesTable();
  updateKpiSummary();
}

window.eliminarAtencionConsultorio = eliminarAtencionConsultorio;
window.eliminarCasoPorId = eliminarAtencionConsultorio;

window.loadCaseFromTable = function(caseId) {
  const list = obtenerCasosConsultorio();
  const found = list.find(x => (x.case_id || x.id) === caseId);
  if (!found) return;

  currentCase = { ...found };
  Object.keys(currentCase).forEach(key => {
    const el = document.getElementById(key);
    if (el) {
      if (el.type === "checkbox") {
        el.checked = Boolean(currentCase[key]);
      } else {
        el.value = currentCase[key] || "";
      }
    }
  });

  const boxEv = document.getElementById("box_evolucion_adherencia");
  if (boxEv) {
    boxEv.style.display = currentCase.tipo_atencion_ce === "Control / Cita Sucesiva" ? "block" : "none";
  }

  SAD_FACTORS.forEach(f => {
    setSadCheckbox(f.id, currentCase[f.id] === 1);
  });

  calculateImc();
  calculateSadPersons();
  checkAllergyWarning(currentCase.alergias);
  unsavedChanges = false;
  switchTab("tab-identificacion");
};

function updateKpiSummary() {
  const list = obtenerCasosConsultorio();

  const totalEl = document.getElementById("kpi_total_consultas");
  const ocupEl = document.getElementById("kpi_ocupacionales");
  const sadEl = document.getElementById("kpi_sad_alto");

  if (totalEl) totalEl.textContent = list.length;
  if (ocupEl) {
    const ocup = list.filter(x => (x.tipo_consulta_ce || "").toLowerCase().includes("ocupacional") || (x.tipo_atencion_ce || "").toLowerCase().includes("ocupacional")).length;
    ocupEl.textContent = ocup;
  }
  if (sadEl) {
    const highSad = list.filter(x => (x.sad_risk_level || "").includes("Alto") || (x.sad_risk_level || "").includes("Crítico")).length;
    sadEl.textContent = highSad;
  }
}

// ==========================================================================
// GENERACIÓN DE DOCUMENTOS PDF (SERVICIO LOCAL EN 8765 Y FALLBACK MODAL)
// ==========================================================================
function setupPdfActions() {
  const btnPdfInforme = document.getElementById("btn_pdf_informe_ce");
  if (btnPdfInforme) {
    btnPdfInforme.addEventListener("click", () => generatePdfDocument("informe"));
  }

  const btnPreview = document.getElementById("btn_preview_ce");
  if (btnPreview) {
    btnPreview.addEventListener("click", () => generatePdfDocument("informe", { soloVistaPrevia: true }));
  }

  const btnImprimir = document.getElementById("btn_imprimir_ce");
  if (btnImprimir) {
    btnImprimir.addEventListener("click", () => guardarEImprimirDirectoCE());
  }

  const btnPdfReceta = document.getElementById("btn_pdf_receta_ce");
  if (btnPdfReceta) {
    btnPdfReceta.addEventListener("click", () => generatePdfDocument("receta"));
  }

  const btnPdfContra = document.getElementById("btn_pdf_contraref_ce");
  if (btnPdfContra) {
    btnPdfContra.addEventListener("click", () => generatePdfDocument("contrareferencia"));
  }

  const modalClose = document.getElementById("modal_close_btn");
  const modalPrint = document.getElementById("modal_print_action_btn");
  const modal = document.getElementById("preview_modal");

  if (modalClose && modal) {
    modalClose.addEventListener("click", () => { modal.style.display = "none"; });
  }
  if (modalPrint) {
    modalPrint.addEventListener("click", () => {
      const prevTitle = document.title;
      const pdfName = (currentCase && currentCase.nombre_archivo_pdf) ? currentCase.nombre_archivo_pdf.replace(/\.pdf$/i, "") : "";
      if (pdfName) document.title = pdfName;
      window.print();
      if (pdfName) setTimeout(() => { document.title = prevTitle; }, 1000);
    });
  }
}

let _imprimiendoDirectoCE = false;
function guardarEImprimirDirectoCE() {
  if (_imprimiendoDirectoCE) return;
  _imprimiendoDirectoCE = true;
  setTimeout(() => { _imprimiendoDirectoCE = false; }, 2000);

  const c = getFormData();
  if (!c.nombre_paciente || !c.dni) {
    alert("Por favor, consigne al menos el Nombre del Paciente y el DNI antes de guardar e imprimir.");
    switchTab("tab-identificacion");
    document.getElementById("nombre_paciente")?.focus();
    _imprimiendoDirectoCE = false;
    return;
  }

  const ok = saveConsultationCase(true);
  if (!ok) {
    _imprimiendoDirectoCE = false;
    return;
  }

  generatePdfDocument("informe");

  setTimeout(() => {
    const prevTitle = document.title;
    const pdfName = (currentCase && currentCase.nombre_archivo_pdf) ? currentCase.nombre_archivo_pdf.replace(/\.pdf$/i, "") : "";
    if (pdfName) document.title = pdfName;
    window.print();
    if (pdfName) setTimeout(() => { document.title = prevTitle; }, 1000);
  }, 400);
}

window.printCaseDirect = function(caseId) {
  window.loadCaseFromTable(caseId);
  generatePdfDocument("informe");
};

function generatePdfDocument(docType, opciones = {}) {
  const soloVistaPrevia = !!(opciones && opciones.soloVistaPrevia);
  const c = getFormData();
  if (!c.nombre_paciente || !c.dni) {
    alert("Debe completar el nombre y DNI del paciente para generar el documento oficial.");
    return;
  }

  if (!c.medico_evaluador || c.medico_evaluador.trim() === "") {
    switchTab("tab-identificacion");
    const selMed = document.getElementById("medico_evaluador");
    if (selMed) {
      selMed.classList.add("input-validation-error");
      selMed.focus();
      selMed.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return;
  }

  // Trazabilidad y auditoría al emitir documento
  const sesion = obtenerSesionAuditoria();
  c.usuario_registro = (sesion && (sesion.username || sesion.usuario)) ? (sesion.username || sesion.usuario) : (c.usuario_registro || "admin");
  c.nombre_usuario_registro = (sesion && (sesion.nombre || sesion.nombre_completo)) ? (sesion.nombre || sesion.nombre_completo) : (c.nombre_usuario_registro || "Administrador");
  c.fecha_hora_generacion_pdf = new Date().toISOString();

  if (!c.case_id && !c.id) {
    c.case_id = "HNCH-CE-" + Date.now();
    c.id = c.case_id;
  } else if (!c.case_id && c.id) {
    c.case_id = c.id;
  } else if (c.case_id && !c.id) {
    c.id = c.case_id;
  }

  let htmlContent = "";
  let filePrefix = "";

  if (docType === "informe") {
    htmlContent = buildInformeHtml(c);
    filePrefix = `CE_INFORME_${(c.numero_cita || '1').replace(/\s+/g, '_')}_${c.dni}`;
  } else if (docType === "receta") {
    htmlContent = buildRecetaHtml(c);
    filePrefix = `CE_RECETA_ORDEN_${c.dni}`;
  } else if (docType === "contrareferencia") {
    htmlContent = buildContrareferenciaHtml(c);
    filePrefix = `CE_CONTRAREFERENCIA_${c.dni}`;
  }

  const sufijoCe = docType === "receta" ? "RECETA" : (docType === "contrareferencia" ? "CONTRAREFERENCIA" : "");

  // Asegurar asignación de numero_correlativo antes de construir el nombre del PDF cuando se guarda oficialmente
  if (!soloVistaPrevia && typeof MotorAlmacenamiento !== "undefined" && typeof MotorAlmacenamiento.guardarCaso === "function") {
    try {
      c.subcarpeta_pdf = "Consultorio Externo/Generacion PDF Consultorio Externo/";
      MotorAlmacenamiento.guardarCaso(c);
      currentCase.case_id = c.case_id;
      currentCase.id = c.id;
      if (c.numero_correlativo) currentCase.numero_correlativo = c.numero_correlativo;
      if (c.codigo_correlativo) currentCase.codigo_correlativo = c.codigo_correlativo;
    } catch (e) {}
  }

  const filename = (typeof MotorAlmacenamiento !== "undefined" && typeof MotorAlmacenamiento.generarNombreArchivoPdf === "function")
    ? MotorAlmacenamiento.generarNombreArchivoPdf(c, sufijoCe)
    : `${filePrefix}_${(c.nombre_paciente.split(" ")[0] || "PACIENTE").replace(/[^a-zA-Z0-9]/g, "")}_${(c.fecha_hora_atencion || "").slice(0, 10).replace(/-/g, "")}.pdf`;

  if (soloVistaPrevia) {
    openModalPreview(htmlContent, filename);
    return;
  }

  // Metadatos de PDF adjuntados antes de guardar en almacenamiento
  c.nombre_archivo_pdf = filename;
  c.subcarpeta_pdf = "Consultorio Externo/Generacion PDF Consultorio Externo/";
  c.fecha_hora_generacion_pdf = new Date().toISOString();

  currentCase.usuario_registro = c.usuario_registro;
  currentCase.nombre_usuario_registro = c.nombre_usuario_registro;
  currentCase.fecha_hora_generacion_pdf = c.fecha_hora_generacion_pdf;
  currentCase.nombre_archivo_pdf = c.nombre_archivo_pdf;
  currentCase.subcarpeta_pdf = c.subcarpeta_pdf;
  currentCase.case_id = c.case_id;
  currentCase.id = c.id;

  try {
    if (typeof MotorAlmacenamiento !== "undefined" && typeof MotorAlmacenamiento.guardarCaso === "function") {
      MotorAlmacenamiento.guardarCaso(c);
      currentCase.case_id = c.case_id;
      currentCase.id = c.id;
    } else {
      const todos = obtenerTodosLosCasosUnificados();
      const idx = todos.findIndex(x => (x.case_id || x.id) === (c.case_id || c.id));
      if (idx >= 0) {
        todos[idx] = { ...todos[idx], ...c };
      } else {
        todos.unshift(c);
      }
      localStorage.setItem(UNIFIED_STORAGE_KEY, JSON.stringify(todos));
    }
    renderCasesTable();
  } catch (e) {
    console.warn("No se pudo actualizar trazabilidad en almacenamiento:", e);
  }

  sendToLocalPdfService(htmlContent, filename);
}

function sendToLocalPdfService(html, filename) {
  const statusEl = document.getElementById("service_status_banner");
  if (statusEl) {
    statusEl.innerHTML = "ℹ️ <b>Modo Nativo Autónomo:</b> Documento oficial preparado (<u>" + filename + "</u>). Previsualización lista para imprimir o Guardar como PDF (A4).";
    statusEl.style.background = "#f0f4f9";
    statusEl.style.borderColor = "#d7dfeb";
    statusEl.style.borderLeft = "4px solid #17365d";
    statusEl.style.color = "#17365d";
  }

  // Guardado físico silencioso en disco mediante microservicio local
  if (typeof MotorAlmacenamiento !== "undefined" && typeof MotorAlmacenamiento.generarPdfMicroservicio === "function") {
    MotorAlmacenamiento.generarPdfMicroservicio(
      html,
      filename,
      "Consultorio Externo/Generacion PDF Consultorio Externo/",
      false
    ).then(function(res) {
      if (res && res.ok) {
        console.log("PDF físico guardado en disco:", res.ruta);
        if (statusEl) {
          statusEl.innerHTML = "✅ <b>PDF Físico Guardado:</b> " + filename + " en carpeta <u>Generacion PDF Consultorio Externo</u>.";
          statusEl.style.background = "#e6f4ea";
          statusEl.style.borderColor = "#ceead6";
          statusEl.style.borderLeft = "4px solid #137333";
          statusEl.style.color = "#137333";
        }
      }
    }).catch(function(err) {
      console.warn("Microservicio local no disponible para guardado automático:", err);
    });
  }

  openModalPreview(html, filename);
}

// Exposición global para botones de PDF, Guardado y Auditoría
window.generatePdfDocument = generatePdfDocument;
window.saveConsultationCase = saveConsultationCase;
window.guardarCaso = saveConsultationCase;
window.emitirDocumento = generatePdfDocument;
window.guardarEImprimirDirectoCE = guardarEImprimirDirectoCE;

function openModalPreview(html, filename) {
  const modal = document.getElementById("preview_modal");
  const modalBody = document.getElementById("modal_preview_body");
  const modalTitle = document.getElementById("modal_title");

  if (!modal || !modalBody) return;

  if (modalTitle) modalTitle.textContent = `Previsualización de Documento: ${filename}`;
  modalBody.innerHTML = html;
  modal.style.display = "flex";
}

// ==========================================================================
// MAQUETACIÓN HTML OFICIAL PARA PDFS (INFORME, RECETA, CONTRAREFERENCIA)
// ==========================================================================
function getCommonPdfHeader(tituloDocumento) {
  return `
    <div style="border-bottom: 2px solid #17365d; padding-bottom: 10px; margin-bottom: 14px; display:flex; justify-content:space-between; align-items:center;">
      <div style="display:flex; align-items:center; gap:12px;">
        <img src="../Logo_CIAT_HNCH.png" style="height:55px;" onerror="this.style.display='none'">
        <div>
          <div style="font-size:13pt; font-weight:800; color:#17365d; text-transform:uppercase;">HOSPITAL NACIONAL CAYETANO HEREDIA</div>
          <div style="font-size:10pt; font-weight:700; color:#2f75b5;">CENTRO DE INFORMACIÓN Y ASISTENCIA TOXICOLÓGICA (CIAT)</div>
          <div style="font-size:8pt; color:#475569;">Director: Dr. Moisés Torres Maure (CMP: 34120 — RNE: 18940)</div>
        </div>
      </div>
      <div style="text-align:right;">
        <div style="background:#f0f4f9; border:1px solid #d7dfeb; color:#17365d; font-size:9pt; font-weight:800; padding:4px 10px; border-radius:4px; display:inline-block;">
          ${tituloDocumento}
        </div>
        <div style="font-size:8pt; color:#64748b; margin-top:3px;">Consultorio Externo Ambulatorio</div>
      </div>
    </div>
  `;
}

function getCommonPdfFooter(c) {
  const caseObj = (typeof c === 'object' && c !== null) ? c : { medico_evaluador: c };
  const paciente = caseObj.nombre_paciente || 'PACIENTE';
  let medico = caseObj.medico_evaluador || 'Dr. Moisés Torres Maure (CMP: 34120 — RNE: 18940)';
  if (medico === "Moisés Torres Maure") {
    medico = "Dr. Moisés Torres Maure (CMP: 34120 — RNE: 18940)";
  }

  return `
    <table style="width: 100%; border: none !important; margin-top: 36px; margin-bottom: 0; border-collapse: collapse;">
      <tr>
        <td style="width: 48%; text-align: center; vertical-align: top; border: none !important; padding: 0 15px;">
          <div style="border-bottom: 1px dashed #475569; height: 60px; margin-bottom: 6px;"></div>
          <div style="font-size: 8.5pt; font-weight: 700; color: #1e293b; min-height: 14px;">${paciente}</div>
          <div style="font-size: 7.5pt; color: #64748b; line-height: 1.3;">Paciente / Firma de Conformidad</div>
          <div style="font-size: 7.5pt; color: transparent; line-height: 1.3;">&nbsp;</div>
        </td>
        <td style="width: 4%; border: none !important; padding: 0;"></td>
        <td style="width: 48%; text-align: center; vertical-align: top; border: none !important; padding: 0 15px;">
          <div style="border-bottom: 1px dashed #475569; height: 60px; margin-bottom: 6px;"></div>
          <div style="font-size: 8.5pt; font-weight: 700; color: #1e293b; min-height: 14px;">${medico}</div>
          <div style="font-size: 7.5pt; color: #64748b; line-height: 1.3;">Médico Evaluador Especialista</div>
          <div style="font-size: 7.5pt; color: #64748b; line-height: 1.3;">Unidad de Toxicología CIAT — HNCH</div>
        </td>
      </tr>
    </table>
  `;
}

function buildInformeHtml(rawCase) {
  const _esc = (typeof MotorAlmacenamiento !== "undefined" && typeof MotorAlmacenamiento.escapeHtml === "function")
    ? MotorAlmacenamiento.escapeHtml
    : (v => String(v === undefined || v === null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"));
  const c = Object.fromEntries(Object.entries(rawCase || {}).map(([k, v]) => [k, typeof v === "string" ? _esc(v) : v]));
  const ordenesList = [];
  if (c.orden_perfil_hepatico) ordenesList.push("[✓] Perfil Hepático (TGO, TGP, Bilirrubinas)");
  if (c.orden_funcion_renal) ordenesList.push("[✓] Función Renal (Urea, Creatinina)");
  if (c.orden_colinesterasa) ordenesList.push("[✓] Actividad de Colinesterasa Sérica/Eritrocitaria");
  if (c.orden_metales_pesados) ordenesList.push("[✓] Dosaje de Metales Pesados en Sangre/Orina (Plomo, Mercurio, Arsénico)");
  if (c.orden_salud_mental) ordenesList.push("[✓] Interconsulta de Control a Salud Mental / Psiquiatría");

  return `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <title>Informe de Consulta Externa Toxicológica</title>
    <style>
      body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 9.5pt; color: #1e293b; margin: 20px; line-height: 1.35; }
      table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
      th, td { border: 1px solid #cbd5e1; padding: 5px 8px; font-size: 8.5pt; }
      th { background-color: #f0f4f9; color: #17365d; font-weight: 700; text-align: left; }
      .section-hdr { background: #17365d; color: #ffffff; padding: 4px 8px; font-weight: 700; font-size: 9pt; margin: 10px 0 4px; border-radius: 3px; }
      .alert-red { background: #fee2e2; border: 1px solid #fca5a5; color: #991b1b; padding: 5px; font-weight: bold; border-radius: 3px; }
      .box-alert-info { background: #f0f4f9; border: 1px solid #d7dfeb; border-left: 4px solid #17365d; padding: 8px; border-radius: 4px; margin-bottom: 8px; }
    </style>
  </head>
  <body>
    ${getCommonPdfHeader("INFORME DE CONSULTA EXTERNA TOXICOLÓGICA")}

    <table>
      <tr>
        <th width="15%">PACIENTE:</th>
        <td width="40%"><b>${c.nombre_paciente || ''}</b></td>
        <th width="15%">DNI / CE:</th>
        <td width="30%"><b>${c.dni || ''}</b></td>
      </tr>
      <tr>
        <th>N° H. CLÍNICA:</th>
        <td>${c.historia_clinica || 'S/N'}</td>
        <th>EDAD / SEXO:</th>
        <td>${c.edad || ''} años / ${c.sexo || ''}</td>
      </tr>
      <tr>
        <th>ATENCIÓN:</th>
        <td><b>${c.tipo_atencion_ce || 'Primera Consulta'}</b> (${c.numero_cita || '1ra Cita'})</td>
        <th>FECHA ATENCIÓN:</th>
        <td>${(c.fecha_hora_atencion || c.fecha_hora_registro || '').replace('T', ' ')}</td>
      </tr>
      <tr>
        <th>ENFOQUE CLÍNICO:</th>
        <td>${c.tipo_consulta_ce || ''}</td>
        <th>PROCEDENCIA:</th>
        <td>${c.departamento || 'LIMA'} - ${c.provincia || 'LIMA'} - ${c.distrito || ''}</td>
      </tr>
      <tr>
        <td colspan="4" style="background:#f8fafc; padding:6px 10px;">
          <div><b>Médico Solicitante / Remitente:</b> <span>${c.medico_solicitante || "Atención espontánea / Sin derivación"}</span></div>
        </td>
      </tr>
    </table>

    ${c.alergias && c.alergias !== 'Ninguna conocida' ? `
      <div class="alert-red">⚠️ ALERGIAS CONSIGNADAS: ${c.alergias}</div>
    ` : ''}

    ${c.tipo_atencion_ce === 'Control / Cita Sucesiva' && c.evolucion_adherencia_ce ? `
      <div class="box-alert-info">
        <div style="font-weight:800; color:#17365d; font-size:8.5pt;">🔄 EVOLUCIÓN Y ADHERENCIA TERAPÉUTICA DESDE LA ÚLTIMA CITA:</div>
        <div style="font-size:8.5pt; color:#1e293b; margin-top:3px; white-space:pre-line;">${c.evolucion_adherencia_ce}</div>
      </div>
    ` : ''}

    <div class="section-hdr">1. CONTEXTO DE EXPOSICIÓN Y ANTECEDENTES OCUPACIONALES</div>
    <table>
      <tr>
        <th width="20%">EMPRESA / TALLER:</th>
        <td width="35%">${c.empresa_laboral || 'No aplica / Domicilio'}</td>
        <th width="18%">RUBRO:</th>
        <td width="27%">${c.rubro_actividad || ''}</td>
      </tr>
      <tr>
        <th>PUESTO / TAREAS:</th>
        <td>${c.puesto_trabajo || ''} (${c.tareas_especificas || ''})</td>
        <th>TIEMPO EXPOSICIÓN:</th>
        <td>${c.tiempo_exposicion || ''}</td>
      </tr>
      <tr>
        <th>AGENTE PRINCIPAL:</th>
        <td><b>${c.agente_principal || ''}</b> (${c.grupo_toxico || ''})</td>
        <th>VÍA / EPP:</th>
        <td>Vía ${c.via_exposicion || ''} | EPP: ${c.uso_epp || ''}</td>
      </tr>
    </table>

    <div class="section-hdr">2. SOMATOMETRÍA, VITALES Y CLASIFICACIÓN NUTRICIONAL (IMC)</div>
    <table>
      <tr>
        <th width="12%">PA:</th>
        <td width="13%">${c.pas || '--'}/${c.pad || '--'} mmHg</td>
        <th width="12%">FC / FR:</th>
        <td width="13%">${c.fc || '--'} lpm / ${c.fr || '--'} rpm</td>
        <th width="12%">PESO / TALLA:</th>
        <td width="13%">${c.peso_kg || '--'} kg / ${c.talla_cm || '--'} cm</td>
        <th width="12%">IMC AUTOMÁTICO:</th>
        <td width="13%"><b>${c.imc_calculado || '--'} kg/m²</b><br><small>(${c.imc_categoria || 'Normal (18.5-24.9)'})</small></td>
      </tr>
    </table>
    <div style="font-size:8.5pt; padding:4px 6px; background:#f8fafc; border:1px solid #e2e8f0; margin-bottom:8px;">
      <b>Examen ambulatorio:</b> Piel: ${c.examen_piel_faneras || 'Sin lesiones'}. Neuro: ${c.examen_neurologico || 'Conservado'}. Cardio-resp: ${c.examen_cardiorespiratorio || 'Murmullo vesicular audible, ruidos cardíacos rítmicos'}.
    </div>

    ${c.sad_score > 0 || c.antecedente_autolesion === "Sí" ? `
      <div class="section-hdr">3. VALORACIÓN DE RIESGO SUICIDA (ESCALA SAD PERSONS)</div>
      <div style="font-size:8.5pt; padding:6px; background:#f0f4f9; border:1px solid #d7dfeb; margin-bottom:8px;">
        Puntaje calculado: <b>${c.sad_score} / 10 puntos</b> | Estratificación: <b>${c.sad_risk_level?.toUpperCase()}</b>.<br>
        Recomendación de seguridad: ${c.sad_clinical_guidance}
      </div>
    ` : ''}

    <div class="section-hdr">${(c.sad_score > 0 || c.antecedente_autolesion === "Sí") ? 4 : 3}. LABORATORIO DE CONTROL TOXICOLÓGICO Y GENERAL</div>
    <table>
      <tr>
        <th>DOSAJES ESPECÍFICOS:</th>
        <td>
          ${c.plomo_sangre ? `Pb-S: <b>${c.plomo_sangre} µg/dL</b>; ` : ''}
          ${c.mercurio_orina_sangre ? `Hg: <b>${c.mercurio_orina_sangre}</b>; ` : ''}
          ${c.arsenico_orina ? `As en orina: <b>${c.arsenico_orina}</b>; ` : ''}
          ${c.colinesterasa_serica ? `Colinesterasa: <b>${String(c.colinesterasa_serica).toUpperCase().includes('U/L') ? c.colinesterasa_serica : c.colinesterasa_serica + ' U/L'}</b>; ` : ''}
        </td>
      </tr>
      <tr>
        <th>ANALÍTICA GENERAL:</th>
        <td>Hb: ${c.hemograma_hb || '--'} g/dL | Creatinina: ${c.creatinina || '--'} mg/dL | Urea: ${c.urea || '--'} | TGO/AST: ${c.tgo_ast || '--'} | TGP/ALT: ${c.tgp_alt || '--'}</td>
      </tr>
      ${c.comparativa_previos ? `<tr><th>ANTECEDENTES Y COMPARATIVA PREVIA:</th><td>${c.comparativa_previos}</td></tr>` : ''}
    </table>

    <div class="section-hdr">${(c.sad_score > 0 || c.antecedente_autolesion === "Sí") ? 5 : 4}. DIAGNÓSTICO CIE-10 Y ANÁLISIS INTEGRAL</div>
    <div style="font-size:9pt; margin-bottom:6px;">
      <b>Diagnóstico Principal:</b> ${c.dx_principal || ''} [CIE-10: <b>${c.cie10_principal || ''}</b>] — Certeza: ${c.certeza_dx_1 || ''}<br>
      ${c.dx_secundario ? `<b>Diagnóstico Secundario:</b> ${c.dx_secundario} [CIE-10: ${c.cie10_secundario}]<br>` : ''}
    </div>
    <div style="font-size:8.5pt; background:#f0f4f9; border:1px solid #d7dfeb; padding:8px; border-radius:4px; white-space:pre-line;">
      ${c.analisis_toxicologico || 'Evaluación médica ambulatoria completada satisfactoriamente.'}
    </div>

    <div class="section-hdr">${(c.sad_score > 0 || c.antecedente_autolesion === "Sí") ? 6 : 5}. PLAN TERAPÉUTICO Y ÓRDENES DE EXÁMENES AUXILIARES DE CONTROL</div>
    <div style="font-size:8.5pt; white-space:pre-line; margin-bottom:8px;">
      ${c.plan_terapeutico || 'Seguimiento por consultorio externo.'}
    </div>

    ${ordenesList.length > 0 ? `
      <div style="background:#f0f4f9; border:1px solid #d7dfeb; padding:6px 10px; border-radius:4px; margin-bottom:8px; font-size:8.5pt;">
        <b>Órdenes de Exámenes Auxiliares Solicitadas:</b><br>
        ${ordenesList.join("<br>")}
      </div>
    ` : ''}

    <!-- PIE DEL INFORME CON FECHA DE PRÓXIMA CITA E INDICACIONES CLARAS PARA EL PACIENTE -->
    <div style="background:#f1f5f9; border:2px solid #cbd5e1; border-left:6px solid #17365d; padding:10px 14px; border-radius:6px; margin-top:10px;">
      <div style="font-size:9.5pt; font-weight:800; color:#17365d; margin-bottom:4px;">
        🗓️ PRÓXIMA CITA DE CONTROL AMBULATORIO: ${c.proxima_cita_fecha || 'Fecha a coordinar'} (${c.proxima_cita_intervalo || 'A los 30 días'})
      </div>
      <div style="font-size:8.5pt; color:#1e293b; line-height:1.4;">
        <b>Indicaciones para el Paciente:</b> ${c.indicaciones_paciente_ce || 'Asistir en ayunas para la toma de muestras de control. Mantener alejamiento de la fuente de exposición. Ante signos de alarma (cefalea intensa, dolor abdominal, debilidad muscular o disnea), acudir de inmediato a Emergencia.'}
      </div>
    </div>

    ${getCommonPdfFooter(c)}
  </body>
  </html>
  `;
}

function buildRecetaHtml(c) {
  const ordenesList = [];
  if (c.orden_perfil_hepatico) ordenesList.push("• [X] Perfil Hepático (TGO, TGP, Bilirrubinas)");
  if (c.orden_funcion_renal) ordenesList.push("• [X] Función Renal (Urea, Creatinina)");
  if (c.orden_colinesterasa) ordenesList.push("• [X] Actividad de Colinesterasa Sérica/Eritrocitaria");
  if (c.orden_metales_pesados) ordenesList.push("• [X] Dosaje de Metales Pesados en Sangre/Orina (Plomo, Mercurio, Arsénico)");
  if (c.orden_salud_mental) ordenesList.push("• [X] Interconsulta de Control a Salud Mental / Psiquiatría");

  return `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <title>Receta Médica y Orden de Control Toxicológico</title>
    <style>
      body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 10pt; color: #1e293b; margin: 25px; line-height: 1.4; }
      .prescription-box { border: 2px solid #17365d; border-radius: 8px; padding: 14px; margin-bottom: 16px; }
      .box-title { font-size: 11pt; font-weight: 800; color: #17365d; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; margin-bottom: 10px; }
      table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
      th, td { border: 1px solid #cbd5e1; padding: 6px 10px; font-size: 9pt; }
      th { background-color: #f0f4f9; color: #17365d; text-align: left; }
    </style>
  </head>
  <body>
    ${getCommonPdfHeader("RECETA MÉDICA Y ORDEN DE CONTROL TOXICOLÓGICO")}

    <table>
      <tr>
        <th width="15%">PACIENTE:</th>
        <td width="40%"><b>${c.nombre_paciente || ''}</b></td>
        <th width="15%">DNI:</th>
        <td width="30%"><b>${c.dni || ''}</b></td>
      </tr>
      <tr>
        <th>DIAGNÓSTICO:</th>
        <td>${c.dx_principal || ''} (${c.cie10_principal || ''})</td>
        <th>FECHA / H.C.:</th>
        <td>${(c.fecha_hora_atencion || c.fecha_hora_registro || '').slice(0, 10)} | HC: ${c.historia_clinica || 'S/N'}</td>
      </tr>
    </table>

    <div class="prescription-box">
      <div class="box-title">💊 RP. INDICACIONES Y PRESCRIPCIÓN MÉDICA AMBULATORIA</div>
      <div style="white-space:pre-line; font-size:9.5pt; min-height:100px;">
        ${c.plan_terapeutico || 'Continuar tratamiento según prescripción clínica individualizada.'}
      </div>
      <div style="font-size:8.5pt; color:#b91c1c; margin-top:8px;">
        * Alergias conocidas: <b>${c.alergias || 'Ninguna consignada'}</b>. No automedicarse.
      </div>
    </div>

    <div class="prescription-box" style="border-color:#2f75b5; background:#f0f4f9;">
      <div class="box-title" style="color:#17365d;">🔬 ÓRDENES DE EXÁMENES AUXILIARES DE CONTROL TOXICOLÓGICO</div>
      <div style="font-size:9.5pt; line-height:1.6;">
        ${ordenesList.length > 0 ? `<b>Exámenes auxiliares marcados:</b><br>${ordenesList.join("<br>")}<br>` : ''}
        ${c.examenes_solicitados_control && ordenesList.length === 0 ? `<b>Exámenes requeridos:</b><br>${c.examenes_solicitados_control}<br>` : ''}
        <div style="margin-top:6px; font-size:8.5pt; color:#475569;">
          * Presentar resultados en su próximo control ambulatorio.
        </div>
      </div>
    </div>

    <!-- PIE CON PRÓXIMA CITA E INDICACIONES AL PACIENTE -->
    <div style="background:#f1f5f9; border:2px solid #17365d; padding:10px 14px; border-radius:6px; margin-top:12px;">
      <div style="font-size:9.5pt; font-weight:800; color:#17365d;">
        🗓️ FECHA DE PRÓXIMA CITA: ${c.proxima_cita_fecha || 'Fecha por citar'} (${c.proxima_cita_intervalo || 'A los 30 días'})
      </div>
      <div style="font-size:8.5pt; color:#1e293b; margin-top:3px;">
        <b>Pautas para el paciente:</b> ${c.indicaciones_paciente_ce || 'Asistir en ayunas a laboratorio. Cumplir estrictamente las medidas de bioseguridad ocupacional.'}
      </div>
    </div>

    ${getCommonPdfFooter(c)}
  </body>
  </html>
  `;
}

function buildContrareferenciaHtml(c) {
  return `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <title>Hoja de Contra-referencia Toxicológica</title>
    <style>
      body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 9.5pt; color: #1e293b; margin: 25px; line-height: 1.4; }
      table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
      th, td { border: 1px solid #cbd5e1; padding: 6px 10px; font-size: 8.5pt; }
      th { background-color: #f0f4f9; color: #17365d; text-align: left; }
      .section-box { border: 1px solid #d7dfeb; background: #f0f4f9; padding: 12px; border-radius: 6px; margin-bottom: 12px; }
      .box-hdr { font-size: 10pt; font-weight: 800; color: #17365d; margin-bottom: 6px; }
    </style>
  </head>
  <body>
    ${getCommonPdfHeader("HOJA DE CONTRA-REFERENCIA / PLAN DE VIGILANCIA")}

    <table>
      <tr>
        <th width="20%">IPRESS DESTINO:</th>
        <td width="40%"><b>${c.contraref_ipress_destino || 'Centro de Salud / Médico Ocupacional Remitente'}</b></td>
        <th width="15%">FECHA:</th>
        <td width="25%">${(c.fecha_hora_atencion || c.fecha_hora_registro || '').slice(0, 10)}</td>
      </tr>
      <tr>
        <th>PACIENTE:</th>
        <td><b>${c.nombre_paciente || ''}</b> (DNI: ${c.dni || ''})</td>
        <th>EDAD / SEXO:</th>
        <td>${c.edad || ''} años / ${c.sexo || ''}</td>
      </tr>
      <tr>
        <th>TIPO DE ATENCIÓN:</th>
        <td>${c.tipo_atencion_ce || 'Consulta Externa'} (${c.numero_cita || 'Control'})</td>
        <th>MOTIVO CONTRA-REF:</th>
        <td>${c.contraref_motivo || 'Vigilancia ambulatoria compartida'}</td>
      </tr>
      <tr>
        <td colspan="4" style="background:#f8fafc; padding:6px 10px;">
          <div><b>Médico Solicitante / Remitente:</b> <span>${c.medico_solicitante || "Atención espontánea / Sin derivación"}</span></div>
        </td>
      </tr>
    </table>

    <div class="section-box">
      <div class="box-hdr">1. RESUMEN CLÍNICO DE ATENCIÓN ESPECIALIZADA EN CIAT - HNCH</div>
      <div style="font-size:8.5pt; white-space:pre-line;">
        Paciente evaluado en consultorio externo especializado por antecedente de exposición a <b>${c.agente_principal || 'agente químico'}</b>.
        Diagnóstico confirmado: <b>${c.dx_principal || ''}</b> (${c.cie10_principal || ''}).
        Somatometría e IMC: <b>${c.imc_calculado || '--'} kg/m²</b> (${c.imc_categoria || 'Normal (18.5-24.9)'}).
        ${c.evolucion_adherencia_ce ? `Evolución clínica desde última cita: ${c.evolucion_adherencia_ce}\n` : ''}
        ${c.sad_score > 0 ? `Evaluación SAD PERSONS: ${c.sad_score}/10 (${c.sad_risk_level}).` : ''}
      </div>
    </div>

    <div class="section-box" style="background:#ffffff; border-color:#cbd5e1;">
      <div class="box-hdr">2. RECOMENDACIONES DIRIGIDAS AL MÉDICO DEL PRIMER NIVEL / OCUPACIONAL</div>
      <div style="font-size:8.5pt; white-space:pre-line;">
        ${c.contraref_indicaciones_ipress || c.plan_terapeutico || 'Continuar plan de vigilancia y control periódico en su establecimiento de origen.'}
      </div>
    </div>

    <div class="section-box" style="background:#fef2f2; border-color:#fca5a5;">
      <div class="box-hdr" style="color:#b91c1c;">⚠️ 3. SIGNOS DE ALARMA PARA RE-EVALUACIÓN URGENTE</div>
      <div style="font-size:8.5pt; color:#7f1d1d;">
        ${c.contraref_signos_alarma || 'Cefalea intensa progresiva, alteraciones neurológicas, cólico abdominal recurrente, disnea súbita o ideación autolesiva.'}
        En caso de presentarse, remitir inmediatamente al Servicio de Emergencia del HNCH.
      </div>
    </div>

    <div style="background:#f1f5f9; border:1px solid #cbd5e1; padding:8px 12px; border-radius:4px; font-size:8.5pt;">
      🗓️ <b>Próximo Control en CIAT-HNCH:</b> ${c.proxima_cita_fecha || 'A coordinar'} (${c.proxima_cita_intervalo || 'A los 30 días'}).
    </div>

    ${getCommonPdfFooter(c)}
  </body>
  </html>
  `;
}
