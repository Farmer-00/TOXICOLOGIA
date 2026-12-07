/**
 * SISTEMA V2.0 DE TOXICOVIGILANCIA — HOSPITAL NACIONAL CAYETANO HEREDIA (HNCH)
 * CENTRO DE INFORMACIÓN Y ASISTENCIA TOXICOLÓGICA (CIAT)
 * 
 * ARCHIVO COMPARTIDO: js/motor_almacenamiento.js
 * Capa centralizada de persistencia (localStorage + Microservicio local puerto 8765).
 * Codificación: UTF-8
 */

(function (global) {
  "use strict";

  // Constantes de Persistencia Unificada
  const STORAGE_KEY = "HNCH_TOX_OPERATIONAL_DB";
  const DRAFT_KEY = STORAGE_KEY + "_DRAFT";
  const META_KEY = STORAGE_KEY + "_META";
  const CUSTOM_KEY = STORAGE_KEY + "_CUSTOM_FIELDS";
  const MEDICOS_KEY = "HNCH_TOX_MEDICOS_EVALUADORES";
  const DELETED_CASES_KEY = "HNCH_TOX_CASOS_ELIMINADOS";
  const CORRELATIVOS_KEY = "HNCH_TOX_CORRELATIVOS";
  const CORRELATIVOS_CONFIG_KEY = "HNCH_TOX_CORRELATIVOS_CONFIG";
  const MODALIDADES_CORRELATIVAS = [
    "INTERCONSULTA",
    "TELEINTERCONSULTA",
    "CONSULTORIO_EXTERNO",
    "NOTA_EVOLUCION"
  ];
  const PREFIJOS_CORRELATIVOS_DEFAULT = {
    INTERCONSULTA: "HNCH-IC",
    TELEINTERCONSULTA: "HNCH-TIC",
    CONSULTORIO_EXTERNO: "HNCH-CE",
    NOTA_EVOLUCION: "HNCH-EVO"
  };

  function esAdministradorActivo() {
    try {
      let sesion = null;
      if (global.Autenticacion) {
        if (typeof global.Autenticacion.esAdmin === "function") {
          return !!global.Autenticacion.esAdmin();
        }
        if (typeof global.Autenticacion.obtenerUsuarioActual === "function") {
          sesion = global.Autenticacion.obtenerUsuarioActual();
        } else if (typeof global.Autenticacion.obtenerSesionActual === "function") {
          sesion = global.Autenticacion.obtenerSesionActual();
        }
      }
      if (!sesion) {
        const raw = sessionStorage.getItem("HNCH_ACTIVE_SESSION") || localStorage.getItem("HNCH_ACTIVE_SESSION");
        if (raw) sesion = JSON.parse(raw);
      }
      if (!sesion) return false;
      const role = String(sesion.role || sesion.rol || "").toLowerCase().trim();
      const user = String(sesion.username || sesion.usuario || "").toLowerCase().trim();
      return role === "admin" || role === "administrador" || user === "admin";
    } catch {
      return false;
    }
  }

  function obtenerClaveModalidadCorrelativo(modalidad) {
    const m = String(modalidad || "").toLowerCase();
    if (m.includes("evolucion") || m.includes("evolución") || m.includes("evo")) return "NOTA_EVOLUCION";
    if (m.includes("tele")) return "TELEINTERCONSULTA";
    if (m.includes("consultorio") || m.includes("ambulatorio")) return "CONSULTORIO_EXTERNO";
    return "INTERCONSULTA";
  }

  function leerConfigCorrelativos() {
    const base = {
      digitos: 4,
      prefijos: { ...PREFIJOS_CORRELATIVOS_DEFAULT },
      override_manual: {
        INTERCONSULTA: false,
        TELEINTERCONSULTA: false,
        CONSULTORIO_EXTERNO: false,
        NOTA_EVOLUCION: false
      }
    };
    try {
      const raw = localStorage.getItem(CORRELATIVOS_CONFIG_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return base;
      const dig = parseInt(parsed.digitos, 10);
      if (Number.isFinite(dig) && dig >= 3 && dig <= 6) base.digitos = dig;
      if (parsed.prefijos && typeof parsed.prefijos === "object") {
        MODALIDADES_CORRELATIVAS.forEach(k => {
          const p = String(parsed.prefijos[k] || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
          if (p) base.prefijos[k] = p.slice(0, 16);
        });
      }
      if (parsed.override_manual && typeof parsed.override_manual === "object") {
        MODALIDADES_CORRELATIVAS.forEach(k => {
          base.override_manual[k] = !!parsed.override_manual[k];
        });
      }
      return base;
    } catch {
      return base;
    }
  }

  function guardarConfigCorrelativos(cfg) {
    try {
      localStorage.setItem(CORRELATIVOS_CONFIG_KEY, JSON.stringify(cfg || leerConfigCorrelativos()));
    } catch (e) {}
  }

  function prefijoPorModalidad(modalidad) {
    const clave = obtenerClaveModalidadCorrelativo(modalidad);
    const cfg = leerConfigCorrelativos();
    return (cfg.prefijos && cfg.prefijos[clave]) || PREFIJOS_CORRELATIVOS_DEFAULT[clave] || "HNCH-IC";
  }

  function formatearNumeroCorrelativo(numero, digitosOpcional = null) {
    const n = parseInt(numero, 10);
    if (!Number.isFinite(n) || n <= 0) return "";
    const dig = (Number.isFinite(digitosOpcional) && digitosOpcional >= 3 && digitosOpcional <= 6)
      ? digitosOpcional
      : leerConfigCorrelativos().digitos;
    return String(n).padStart(dig, "0");
  }

  function formatearCodigoCorrelativo(modalidad, numero) {
    const numStr = formatearNumeroCorrelativo(numero);
    if (!numStr) return "";
    return `${prefijoPorModalidad(modalidad)}-${numStr}`;
  }

  function leerCorrelativos() {
    try {
      const raw = localStorage.getItem(CORRELATIVOS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === "object") ? parsed : {};
    } catch {
      return {};
    }
  }

  function guardarCorrelativos(map) {
    try { localStorage.setItem(CORRELATIVOS_KEY, JSON.stringify(map || {})); } catch (e) {}
  }

  function calcularMaximosDesdeCasos(listaCasos = []) {
    const maxMap = {
      INTERCONSULTA: 0,
      TELEINTERCONSULTA: 0,
      CONSULTORIO_EXTERNO: 0,
      NOTA_EVOLUCION: 0
    };
    const explorar = (arr) => {
      if (!Array.isArray(arr)) return;
      arr.forEach(c => {
        if (!c || typeof c !== "object") return;
        const k = obtenerClaveModalidadCorrelativo(c.modalidad);
        const n = parseInt(c.numero_correlativo, 10);
        if (Number.isFinite(n) && n > (maxMap[k] || 0)) maxMap[k] = n;
      });
    };
    explorar(listaCasos);
    try {
      const trash = JSON.parse(localStorage.getItem("HNCH_TOX_PAPELERA_HISTORICO") || "[]");
      explorar(trash);
    } catch {}
    return maxMap;
  }

  function sincronizarCorrelativosDesdeCasos(listaCasos = [], correlativosEntrantes = null, respetarOverrideManual = true) {
    const map = leerCorrelativos();
    const cfg = leerConfigCorrelativos();
    const override = (respetarOverrideManual && cfg && cfg.override_manual) ? cfg.override_manual : {};

    if (correlativosEntrantes && typeof correlativosEntrantes === "object") {
      Object.keys(correlativosEntrantes).forEach(k => {
        const v = parseInt(correlativosEntrantes[k], 10);
        if (Number.isFinite(v) && v >= 0) {
          if (override[k]) return;
          if (v > (parseInt(map[k], 10) || 0)) map[k] = v;
        }
      });
    }

    const maxCasos = calcularMaximosDesdeCasos(listaCasos);
    MODALIDADES_CORRELATIVAS.forEach(k => {
      if (override[k]) {
        if (!Number.isFinite(parseInt(map[k], 10)) || parseInt(map[k], 10) < 0) map[k] = 0;
        return;
      }
      if (maxCasos[k] > (parseInt(map[k], 10) || 0)) {
        map[k] = maxCasos[k];
      }
    });

    guardarCorrelativos(map);
    return map;
  }

  function obtenerSiguienteCorrelativo(modalidad, listaCasos = []) {
    const k = obtenerClaveModalidadCorrelativo(modalidad);
    const map = sincronizarCorrelativosDesdeCasos(listaCasos, null, true);
    const actual = parseInt(map[k], 10);
    const base = Number.isFinite(actual) && actual >= 0 ? actual : 0;
    const siguiente = base + 1;
    map[k] = siguiente;
    guardarCorrelativos(map);
    return siguiente;
  }

  function normalizarTextoComparacion(txt) {
    return String(txt || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase();
  }

  function sonPacientesDistintos(prev, nuevo) {
    if (!prev || !nuevo) return false;
    const dniPrev = String(prev.dni_paciente || prev.numero_documento || prev.dni || "").replace(/[^\w]/g, "").toUpperCase();
    const dniNuevo = String(nuevo.dni_paciente || nuevo.numero_documento || nuevo.dni || "").replace(/[^\w]/g, "").toUpperCase();
    if (dniPrev.length >= 6 && dniNuevo.length >= 6 && dniPrev !== dniNuevo) {
      return true;
    }
    const nomPrev = normalizarTextoComparacion(prev.nombre_paciente);
    const nomNuevo = normalizarTextoComparacion(nuevo.nombre_paciente);
    if (!dniPrev && !dniNuevo && nomPrev.length >= 4 && nomNuevo.length >= 4 && nomPrev !== nomNuevo) {
      const tokensPrev = new Set(nomPrev.split(" ").filter(w => w.length >= 3));
      const tokensNuevo = nomNuevo.split(" ").filter(w => w.length >= 3);
      const comparte = tokensNuevo.some(w => tokensPrev.has(w));
      if (!comparte) return true;
    }
    return false;
  }

  function generarNombreArchivoPdf(caso, sufijoTipo = "") {
    const c = caso || {};
    const d = new Date();
    const fechaRaw = c.fecha_evolucion || c.fecha_hora_interconsulta || c.fecha_hora_solicitud || c.fecha_hora_atencion || c.fecha_hora_registro || "";
    let fechaYmd = "";
    let horaHm = "";
    const mIso = String(fechaRaw).match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?/);
    if (mIso) {
      fechaYmd = `${mIso[1]}${mIso[2]}${mIso[3]}`;
      if (mIso[4] && mIso[5]) horaHm = `${mIso[4]}${mIso[5]}`;
    }
    if (!fechaYmd) {
      fechaYmd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    }
    if (!horaHm) {
      const mHora = String(c.hora_evolucion || "").match(/^(\d{1,2}):(\d{2})/);
      horaHm = mHora
        ? `${String(mHora[1]).padStart(2, "0")}${mHora[2]}`
        : `${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
    }
    const clave = obtenerClaveModalidadCorrelativo(c.modalidad);
    const etiquetaMod = clave === "NOTA_EVOLUCION" ? "EVOLUCION" : clave === "TELEINTERCONSULTA" ? "TELEINTERCONSULTA" : clave === "CONSULTORIO_EXTERNO" ? "CONSULTORIO" : "INTERCONSULTA";
    const corrStr = formatearNumeroCorrelativo(c.numero_correlativo);
    const segCorr = corrStr ? `_${corrStr}` : "";
    const dniLimpio = String(c.dni_paciente || c.numero_documento || c.dni || c.historia_clinica || "SINDOC").replace(/[^\w]/g, "").toUpperCase() || "SINDOC";
    const apellidoLimpio = normalizarTextoComparacion(c.nombre_paciente || "PACIENTE").split(" ").slice(0, 2).join("_").replace(/[^A-Z0-9_]/g, "") || "PACIENTE";
    const extra = sufijoTipo ? `_${String(sufijoTipo).replace(/[^A-Za-z0-9]/g, "").toUpperCase()}` : "";
    return `${fechaYmd}_${horaHm}_${etiquetaMod}${extra}${segCorr}_${dniLimpio}_${apellidoLimpio}.pdf`;
  }

  /**
   * Obtiene la lista definitiva de identificadores de casos eliminados
   * @returns {Array<string>} Lista de case_id / id excluidos
   */
  function obtenerCasosEliminados() {
    try {
      const raw = localStorage.getItem(DELETED_CASES_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(x => String(x).trim()).filter(Boolean) : [];
    } catch {
      return [];
    }
  }

  /**
   * Registra un ID de caso en la lista de exclusión definitiva
   * @param {string} caseId ID del caso a excluir
   */
  function registrarCasoEliminado(caseId) {
    if (!caseId) return;
    try {
      const idStr = String(caseId).trim();
      if (!idStr) return;
      const eliminados = obtenerCasosEliminados();
      if (!eliminados.includes(idStr)) {
        eliminados.push(idStr);
        localStorage.setItem(DELETED_CASES_KEY, JSON.stringify(eliminados));
      }
    } catch (e) {
      console.error("Error registrando caso eliminado:", e);
    }
  }

  const MEDICOS_PREDETERMINADOS = [
    {
      id: "MED-001",
      genero: "Masculino",
      prefijo: "Dr.",
      nombres: "Moisés",
      apellidos: "Torres Maure",
      nombreCompleto: "Dr. Moisés Torres Maure",
      cmp: "34120",
      rne: "18940",
      cargo: "Director CIAT",
      activo: true
    },
    {
      id: "MED-002",
      genero: "Femenino",
      prefijo: "Dra.",
      nombres: "Elvia Ximena",
      apellidos: "Tapia Ibañez",
      nombreCompleto: "Dra. Elvia Ximena Tapia Ibañez",
      cmp: "",
      rne: "",
      cargo: "Médico Evaluador CIAT",
      activo: true
    },
    {
      id: "MED-003",
      genero: "Masculino",
      prefijo: "Dr.",
      nombres: "Joel",
      apellidos: "Llerena Flores",
      nombreCompleto: "Dr. Joel Llerena Flores",
      cmp: "",
      rne: "",
      cargo: "Médico Evaluador CIAT",
      activo: true
    },
    {
      id: "MED-004",
      genero: "Masculino",
      prefijo: "Dr.",
      nombres: "Igor Lludbick Thomas",
      apellidos: "Vega Cornejo",
      nombreCompleto: "Dr. Igor Lludbick Thomas Vega Cornejo",
      cmp: "",
      rne: "",
      cargo: "Médico Evaluador CIAT",
      activo: true
    },
    {
      id: "MED-005",
      genero: "Masculino",
      prefijo: "Dr.",
      nombres: "David Roman",
      apellidos: "Espinoza Colonia",
      nombreCompleto: "Dr. David Roman Espinoza Colonia",
      cmp: "",
      rne: "",
      cargo: "Médico Evaluador CIAT",
      activo: true
    },
    {
      id: "MED-006",
      genero: "Masculino",
      prefijo: "Dr.",
      nombres: "Gerson",
      apellidos: "Vilca Ayllon",
      nombreCompleto: "Dr. Gerson Vilca Ayllon",
      dni: "46997151",
      cmp: "78491",
      rne: "35120",
      cargo: "Médico Evaluador CIAT",
      activo: true
    }
  ];

  // Microservicio Local HNCH
  const MICROSERVICE_URL = "http://127.0.0.1:8765";
  const MICROSERVICE_TOKEN = "HNCH_TOX_V33_LOCAL_ARCHIVE_8F3D2A";
  const APP_VERSION = "V2.0";

  // Lista de suscriptores para reactividad ante cambios
  const suscriptores = [];

  /**
   * Genera un identificador único para el caso
   */
  function generarIdCaso(prefijo = "HNCH-TOX") {
    const d = new Date();
    const anio = d.getFullYear();
    const mes = String(d.getMonth() + 1).padStart(2, "0");
    const dia = String(d.getDate()).padStart(2, "0");
    const rand = Math.floor(1000 + Math.random() * 9000);
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    const ss = String(d.getSeconds()).padStart(2, "0");
    return `${prefijo}-${anio}${mes}${dia}-${hh}${min}${ss}-${rand}`;
  }

  /**
   * Obtiene la clave de identificación de un registro
   */
  function obtenerClaveRegistro(r, index = 0) {
    return String(r?.case_id || r?.id || r?.numero_caso || `HNCH_TMP_${index}`).trim();
  }

  /**
   * Normaliza un registro para garantizar consistencia de campos clínicos base
   */
  function escapeHtml(val) {
    if (val === undefined || val === null) return "";
    return String(val).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function obtenerFechaLocalISO(fecha) {
    const d = fecha instanceof Date ? fecha : (fecha ? new Date(fecha) : new Date());
    if (Number.isNaN(d.getTime())) return "";
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function normalizarRegistro(r) {
    if (!r || typeof r !== "object") return null;
    const item = { ...r };
    if (!item.case_id && item.id) item.case_id = item.id;
    if (!item.case_id) item.case_id = generarIdCaso();
    if (!item.fecha_hora_registro) item.fecha_hora_registro = new Date().toISOString();

    const doc = item.dni_paciente || item.numero_documento || item.dni || "";
    if (doc) {
      if (!item.dni_paciente) item.dni_paciente = doc;
      if (!item.numero_documento) item.numero_documento = doc;
      if (!item.dni) item.dni = doc;
    }

    const pssRaw = item.pss_puntaje_calculado ?? item.pss_score ?? item.pss_puntaje ?? item.pss;
    if (pssRaw !== undefined && pssRaw !== null && String(pssRaw).trim() !== "") {
      const mPss = String(pssRaw).match(/(\d+)/);
      if (mPss) {
        const pssNum = parseInt(mPss[1], 10);
        if (Number.isFinite(pssNum) && pssNum >= 0 && pssNum <= 4) {
          if (item.pss_puntaje_calculado === undefined || item.pss_puntaje_calculado === null || item.pss_puntaje_calculado === "") item.pss_puntaje_calculado = pssNum;
          if (item.pss_score === undefined || item.pss_score === null || item.pss_score === "") item.pss_score = pssNum;
          if (!item.pss_descripcion_calculada) {
            const labelsPss = ["0 - Ninguno", "1 - Leve", "2 - Moderado", "3 - Grave", "4 - Fatal"];
            item.pss_descripcion_calculada = item.pss_nivel || labelsPss[pssNum] || String(pssNum);
          }
        }
      }
    }

    const medEval = item.medico_unidad_evaluador || item.medico_evaluador || item.medico_consultor_ciat || "";
    if (medEval) {
      if (!item.medico_unidad_evaluador) item.medico_unidad_evaluador = medEval;
      if (!item.medico_evaluador) item.medico_evaluador = medEval;
    }

    const dest = item.destino_final || item.destino_recomendado || item.conclusion_destino || item.recomendacion_principal || "";
    if (dest && !item.destino_final) item.destino_final = dest;

    if (!item.via && item.via_exposicion) item.via = item.via_exposicion;
    if (!item.gcs && (item.gcs_total || item.sv_glasgow)) item.gcs = item.gcs_total || item.sv_glasgow;
    if (!item.imc_ce && item.imc_calculado) item.imc_ce = item.imc_calculado;
    if (item.sad_persons_score === undefined && item.sad_score !== undefined) item.sad_persons_score = item.sad_score;
    if (!item.sad_persons_nivel && item.sad_risk_level) item.sad_persons_nivel = item.sad_risk_level;
    if (!item.alergias_paciente && (item.ant_alergias || item.alergias_medicamentosas || item.antecedentes_alergias)) {
      item.alergias_paciente = item.ant_alergias || item.alergias_medicamentosas || item.antecedentes_alergias;
    }
    if (!item.plan_sugerencia_texto && (item.plan_sugerencias || item.plan_recomendaciones_texto || item.plan_p)) {
      item.plan_sugerencia_texto = item.plan_sugerencias || item.plan_recomendaciones_texto || item.plan_p;
    }
    if (!item.analisis_toxicologico && (item.analisis_a || item.relato_clinico || item.motivo_consulta)) {
      item.analisis_toxicologico = item.analisis_a || item.relato_clinico || item.motivo_consulta;
    }
    return item;
  }

  function _normalizarRegistroLegacyPlaceholder(r) {
    if (!r || typeof r !== "object") return null;
    const item = { ...r };
    if (!item.case_id && item.id) item.case_id = item.id;
    if (!item.case_id) item.case_id = generarIdCaso();
    if (!item.fecha_hora_registro) item.fecha_hora_registro = new Date().toISOString();
    return item;
  }

  /**
   * Fusión inteligente de dos colecciones de registros sin pérdida de datos,
   * resolviendo conflictos por fecha de última modificación.
   */
  function fusionarColecciones(base = [], entrante = []) {
    const mapa = new Map();

    base.forEach((r, idx) => {
      const norm = normalizarRegistro(r);
      if (norm) mapa.set(obtenerClaveRegistro(norm, idx), norm);
    });

    entrante.forEach((r, idx) => {
      const norm = normalizarRegistro(r);
      if (!norm) return;
      const k = obtenerClaveRegistro(norm, idx);
      if (!mapa.has(k)) {
        mapa.set(k, norm);
      } else {
        const actual = mapa.get(k);
        const fechaActual = String(actual.fecha_ultima_modificacion || actual.fecha_hora_registro || "");
        const fechaNueva = String(norm.fecha_ultima_modificacion || norm.fecha_hora_registro || "");
        mapa.set(k, fechaNueva >= fechaActual ? { ...actual, ...norm } : { ...norm, ...actual });
      }
    });

    return Array.from(mapa.values());
  }

  const CASOS_BASE_OPERATIVOS = [
    {
      case_id: "HNCH-CE-20261006-1001",
      modalidad: "CONSULTORIO_EXTERNO",
      fecha_hora_registro: "2026-10-06T00:15:00.000Z",
      usuario_registro: "gvilca",
      nombre_usuario_registro: "Dr. Gerson Vilca Ayllon",
      fecha_hora_generacion_pdf: "2026-10-06T00:15:00.000Z",
      dni_paciente: "45892104",
      dni: "45892104",
      numero_documento: "45892104",
      nombre_paciente: "VALENCIA MIRANDA, CARMEN ROSA",
      historia_clinica: "2026-90412",
      edad_anios: 41,
      sexo: "Femenino",
      telefono_paciente: "984512304",
      ocupacion: "Pintora Industrial / Artes Gráficas",
      agente_principal: "Vapores de Tolueno y Solventes Orgánicos (Thinner)",
      grupo_toxico: "Solventes e Hidrocarburos",
      via_exposicion: "Inhalatoria crónica laboral",
      diagnostico_1: "Efecto tóxico de otros disolventes orgánicos especificados",
      cie10_1: "T52.8",
      certeza_dx_1: "Confirmado",
      diagnostico_2: "Otras polineuropatías especificadas por agentes tóxicos",
      cie10_2: "G62.8",
      certeza_dx_2: "Probable",
      medico_evaluador: "Dr. Gerson Vilca Ayllon",
      medico_unidad_evaluador: "Dr. Gerson Vilca Ayllon",
      cmp_evaluador: "78491",
      rne_evaluador: "35120",
      destino_final: "Alta ambulatoria con seguimiento en 30 días",
      conclusion_destino: "Alta con control ocupacional",
      pss_puntaje_calculado: 1,
      pss: 1,
      plan_manejo: "Ácido hipúrico en orina 24h, perfil hepático y retiro de exposición por 30 días."
    },
    {
      case_id: "HNCH-CE-20261006-1002",
      modalidad: "CONSULTORIO_EXTERNO",
      fecha_hora_registro: "2026-10-06T00:20:00.000Z",
      usuario_registro: "gvilca",
      nombre_usuario_registro: "Dr. Gerson Vilca Ayllon",
      fecha_hora_generacion_pdf: "2026-10-06T00:20:00.000Z",
      dni_paciente: "71458290",
      dni: "71458290",
      numero_documento: "71458290",
      nombre_paciente: "RUIZ PAREDES, JORGE LUIS",
      historia_clinica: "2026-91054",
      edad_anios: 29,
      sexo: "Masculino",
      telefono_paciente: "991823740",
      ocupacion: "Agricultor / Fumigador Rural",
      agente_principal: "Plaguicida Carbamato (Metomilo)",
      grupo_toxico: "Plaguicidas e Insecticidas",
      via_exposicion: "Digestiva e inhalatoria",
      diagnostico_1: "Efecto tóxico de plaguicidas organofosforados y carbamatos",
      cie10_1: "T60.0",
      certeza_dx_1: "Confirmado",
      diagnostico_2: "Examen de seguimiento consecutivo a tratamiento médico",
      cie10_2: "Z09.0",
      certeza_dx_2: "Confirmado",
      medico_evaluador: "Dr. Gerson Vilca Ayllon",
      medico_unidad_evaluador: "Dr. Gerson Vilca Ayllon",
      cmp_evaluador: "78491",
      rne_evaluador: "35120",
      destino_final: "Alta epidemiológica temporal con control en 3 semanas",
      conclusion_destino: "Alta con control de colinesterasa",
      pss_puntaje_calculado: 1,
      pss: 1,
      plan_manejo: "Dosaje de Colinesterasa sérica/eritrocitaria de control. Prohibición de aplicar plaguicidas x 30 días."
    },
    {
      case_id: "HNCH-IC-20261006-2001",
      modalidad: "INTERCONSULTA",
      fecha_hora_registro: "2026-10-06T00:25:00.000Z",
      usuario_registro: "gvilca",
      nombre_usuario_registro: "Dr. Gerson Vilca Ayllon",
      fecha_hora_generacion_pdf: "2026-10-06T00:25:00.000Z",
      servicio_solicitante: "Emergencia Adultos — Shock Trauma",
      cama_ubicacion: "ST-03",
      medico_solicitante: "Dr. Carlos Benavides (Emergenciólogo)",
      tiempo_respuesta_min: "12 min (Inmediata)",
      dni_paciente: "10293847",
      dni: "10293847",
      numero_documento: "10293847",
      nombre_paciente: "QUISPE HUAMÁN, MARCOS ANTONIO",
      historia_clinica: "2026-38472",
      edad_anios: 48,
      sexo: "Masculino",
      peso_kg: 68.0,
      agente_principal: "Clorpirifos concentrado (OF)",
      grupo_toxico: "Plaguicidas Organofosforados",
      via_exposicion: "Oral accidental / ~100 mL",
      tiempo_exposicion_h: 2.5,
      toxidrome: "Síndrome Colinérgico Muscarínico y Nicotínico",
      diagnostico_1: "Efecto tóxico de plaguicidas organofosforados y carbamatos",
      cie10_1: "T60.0",
      certeza_dx_1: "Confirmado",
      leucocitos: "14.8",
      hemoglobina: "13.9",
      plaquetas: "215",
      urea: "38",
      creatinina: "1.35",
      colinesterasa_serica: "1240",
      pss_score: 3,
      pss_puntaje_calculado: 3,
      pss: 3,
      pop_score: 8,
      sad_score: 1,
      sad_persons_score: 1,
      medico_evaluador: "Dr. Gerson Vilca Ayllon",
      medico_unidad_evaluador: "Dr. Gerson Vilca Ayllon",
      destino_recomendado: "UCI / Shock Trauma",
      revaloracion_indicada: "Sí (en 2 horas)",
      interconsulta_psiquiatria: "No aplica",
      analisis_toxicologico: "Intoxicación severa por organofosforado con síndrome colinérgico pleno. En ventilación mecánica y atropinización.",
      plan_sugerencias: "Continuar atropinización EV seriada, Pralidoxima 1g EV c/6h, monitoreo de colinesterasa en 24h."
    },
    {
      case_id: "HNCH-IC-20261006-2002",
      modalidad: "INTERCONSULTA",
      fecha_hora_registro: "2026-10-06T00:30:00.000Z",
      usuario_registro: "gvilca",
      nombre_usuario_registro: "Dr. Gerson Vilca Ayllon",
      fecha_hora_generacion_pdf: "2026-10-06T00:30:00.000Z",
      servicio_solicitante: "Emergencia — Tópico de Medicina 2",
      cama_ubicacion: "MED-14",
      medico_solicitante: "Dra. Patricia Alva (Médico de Guardia)",
      tiempo_respuesta_min: "18 min",
      dni_paciente: "48572019",
      dni: "48572019",
      numero_documento: "48572019",
      nombre_paciente: "FLORES CHÁVEZ, DANIELA LUCÍA",
      historia_clinica: "2026-48572",
      edad_anios: 22,
      sexo: "Femenino",
      peso_kg: 54.0,
      agente_principal: "Loxosceles laeta (Veneno aracnídico)",
      grupo_toxico: "Animales ponzoñosos / Esfingomielinasa D",
      via_exposicion: "Mordedura en muslo derecho",
      tiempo_exposicion_h: 18,
      diagnostico_1: "Contacto traumático con arañas venenosas (Loxoscelismo)",
      cie10_1: "X21",
      certeza_dx_1: "Confirmado",
      diagnostico_2: "Otras anemias hemolíticas no autoinmunitarias",
      cie10_2: "D59.4",
      certeza_dx_2: "Confirmado",
      leucocitos: "16.2",
      hemoglobina: "9.1",
      plaquetas: "145",
      urea: "56",
      creatinina: "1.82",
      pss_score: 3,
      pss_puntaje_calculado: 3,
      pss: 3,
      sad_score: 0,
      sad_persons_score: 0,
      medico_evaluador: "Dr. Gerson Vilca Ayllon",
      medico_unidad_evaluador: "Dr. Gerson Vilca Ayllon",
      destino_recomendado: "Observación de Emergencia / Revaloración",
      revaloracion_indicada: "Sí (en 4 horas)",
      interconsulta_psiquiatria: "No aplica",
      analisis_toxicologico: "Loxoscelismo cutáneo-visceral agudo con hemólisis intravascular franca y compromiso renal inicial.",
      plan_sugerencias: "Hidratación endovenosa a 40 ml/kg/día con alcalinización urinaria, corticoterapia EV, balance hídrico estricto."
    },
    {
      case_id: "HNCH-TIC-20261006-3001",
      modalidad: "TELEINTERCONSULTA",
      fecha_hora_registro: "2026-10-06T00:35:00.000Z",
      usuario_registro: "gvilca",
      nombre_usuario_registro: "Dr. Gerson Vilca Ayllon",
      fecha_hora_generacion_pdf: "2026-10-06T00:35:00.000Z",
      ipress_nombre: "P.S. Santa Rosa de Quives (I-2)",
      ipress_departamento: "Lima",
      ipress_provincia: "Canta",
      ipress_distrito: "Santa Rosa de Quives",
      medico_solicitante: "Dr. Andrés Gómez",
      medico_cmp: "82140",
      contacto_telefono: "974128503",
      canal_comunicacion: "Telefónica / WhatsApp institucional",
      condicion_conectividad: "Estable",
      dni_paciente: "08472910",
      dni: "08472910",
      numero_documento: "08472910",
      nombre_paciente: "MENDOZA SÁNCHEZ, RICARDO EMANUEL",
      historia_clinica: "4591-SR",
      edad_anios: 34,
      sexo: "Masculino",
      peso_kg: 72.0,
      agente_principal: "Bothrops atrox (Jergón de la Costa / Selva)",
      diagnostico_1: "Efecto tóxico de veneno de serpiente — Accidente Botrópico Moderado",
      cie10_1: "T63.0",
      certeza_dx_1: "Confirmado",
      conclusion_destino: "Observación de Emergencia en IPRESS con Ref. Condicional",
      destino_final: "Observación de Emergencia en IPRESS con Ref. Condicional",
      medico_consultor_ciat: "Dr. Gerson Vilca Ayllon",
      medico_unidad_evaluador: "Dr. Gerson Vilca Ayllon",
      cmp_consultor_ciat: "CMP: 78491 — RNE: 35120",
      pss_puntaje: 2,
      pss_puntaje_calculado: 2,
      pss: 2,
      plan_recomendaciones_texto: "Suero Antiofídico Polivalente 4 frascos EV en 60 min, analgesia con Paracetamol/Tramadol (Prohibido AINEs), prueba de coagulación en 6 horas."
    },
    {
      case_id: "HNCH-TIC-20261006-3002",
      modalidad: "TELEINTERCONSULTA",
      fecha_hora_registro: "2026-10-06T00:40:00.000Z",
      usuario_registro: "gvilca",
      nombre_usuario_registro: "Dr. Gerson Vilca Ayllon",
      fecha_hora_generacion_pdf: "2026-10-06T00:40:00.000Z",
      ipress_nombre: "Hospital de Barranca (II-1)",
      ipress_departamento: "Lima",
      ipress_provincia: "Barranca",
      ipress_distrito: "Barranca",
      medico_solicitante: "Dra. Carmen Morales",
      medico_cmp: "75412",
      contacto_telefono: "981452309",
      canal_comunicacion: "Videollamada sincrónica Google Meet",
      condicion_conectividad: "Estable",
      dni_paciente: "73829104",
      dni: "73829104",
      numero_documento: "73829104",
      nombre_paciente: "LÓPEZ GUTIÉRREZ, SOFÍA VALENTINA",
      historia_clinica: "HB-98214",
      edad_anios: 3,
      sexo: "Femenino",
      peso_kg: 14.0,
      agente_principal: "Ácido Clorhídrico (Ácido Muriático comercial 18%)",
      diagnostico_1: "Efecto tóxico de sustancias corrosivas — Ingesta cáustica ácida",
      cie10_1: "T54.0",
      certeza_dx_1: "Confirmado",
      conclusion_destino: "Hospitalización en Pediatría / Preparación EDA",
      destino_final: "Hospitalización en Pediatría / Preparación EDA",
      medico_consultor_ciat: "Dr. Gerson Vilca Ayllon",
      medico_unidad_evaluador: "Dr. Gerson Vilca Ayllon",
      cmp_consultor_ciat: "CMP: 78491 — RNE: 35120",
      pss_puntaje: 2,
      pss_puntaje_calculado: 2,
      pss: 2,
      plan_recomendaciones_texto: "NPO estricto, omeprazol EV 14 mg/día, analgesia parenteral, contraindicado lavado o vómito, Endoscopía Digestiva Alta reglada en 12-24h."
    },
    {
      case_id: "HNCH-TIC-20261006-4001",
      modalidad: "TELEINTERCONSULTA",
      fecha_hora_registro: "2026-10-06T01:10:00.000Z",
      usuario_registro: "gvilca",
      nombre_usuario_registro: "Dr. Gerson Vilca Ayllon",
      fecha_hora_generacion_pdf: "2026-10-06T01:10:00.000Z",
      ipress_nombre: "C.S. Huaral (I-3)",
      ipress_departamento: "Lima",
      ipress_provincia: "Huaral",
      ipress_distrito: "Huaral",
      medico_solicitante: "Dr. Manuel Ramos",
      medico_cmp: "68412",
      contacto_telefono: "987654321",
      canal_comunicacion: "Telefónica / WhatsApp institucional",
      condicion_conectividad: "Estable",
      dni_paciente: "41829035",
      dni: "41829035",
      numero_documento: "41829035",
      nombre_paciente: "ALARCÓN BENÍTEZ, HÉCTOR GONZALO",
      historia_clinica: "2026-78410",
      edad_anios: 36,
      sexo: "Masculino",
      peso_kg: 70.0,
      agente_principal: "Plaguicida Organofosforado (Metamidofos 600)",
      grupo_toxico: "Plaguicidas Organofosforados",
      via_exposicion: "Cutánea y digestiva accidental en faena agrícola",
      diagnostico_1: "Efecto tóxico de plaguicidas organofosforados — Síndrome Colinérgico",
      cie10_1: "T60.0",
      certeza_dx_1: "Confirmado",
      conclusion_destino: "TRANSFERENCIA URGENTE a Hospital Nacional Cayetano Heredia",
      destino_final: "TRANSFERENCIA URGENTE a Hospital Nacional Cayetano Heredia",
      medico_consultor_ciat: "Dr. Gerson Vilca Ayllon",
      medico_unidad_evaluador: "Dr. Gerson Vilca Ayllon",
      cmp_consultor_ciat: "CMP: 78491 — RNE: 35120",
      pss_puntaje: 2,
      pss_puntaje_calculado: 2,
      pss: 2,
      plan_recomendaciones_texto: "Descontaminación cutánea inmediata con agua y jabón, retiro de ropa contaminada, inicio de Atropina EV 2mg en bolo y traslado urgente en ambulancia tipo II con oxígeno al HNCH."
    },
    {
      case_id: "HNCH-IC-20261006-4002",
      modalidad: "INTERCONSULTA",
      fecha_hora_registro: "2026-10-06T01:25:00.000Z",
      usuario_registro: "gvilca",
      nombre_usuario_registro: "Dr. Gerson Vilca Ayllon",
      fecha_hora_generacion_pdf: "2026-10-06T01:25:00.000Z",
      servicio_solicitante: "Emergencia Adultos — Shock Trauma",
      cama_ubicacion: "ST-02",
      medico_solicitante: "Dr. Carlos Benavides (Emergenciólogo)",
      tiempo_respuesta_min: "10 min (Inmediata)",
      dni_paciente: "41829035",
      dni: "41829035",
      numero_documento: "41829035",
      nombre_paciente: "ALARCÓN BENÍTEZ, HÉCTOR GONZALO",
      historia_clinica: "2026-78410",
      edad_anios: 36,
      sexo: "Masculino",
      peso_kg: 70.0,
      agente_principal: "Plaguicida Organofosforado (Metamidofos 600)",
      grupo_toxico: "Plaguicidas Organofosforados",
      via_exposicion: "Dérmica e inhalatoria / Exposición laboral aguda",
      tiempo_exposicion_h: 2.0,
      toxidrome: "Síndrome Colinérgico Moderado a Severo",
      diagnostico_1: "Efecto tóxico de plaguicidas organofosforados y carbamatos",
      cie10_1: "T60.0",
      certeza_dx_1: "Confirmado",
      leucocitos: "13.5",
      hemoglobina: "14.2",
      plaquetas: "230",
      urea: "34",
      creatinina: "1.18",
      colinesterasa_serica: "2100",
      pss_score: 2,
      pss_puntaje_calculado: 2,
      pss: 2,
      pop_score: 6,
      sad_score: 0,
      sad_persons_score: 0,
      medico_evaluador: "Dr. Gerson Vilca Ayllon",
      medico_unidad_evaluador: "Dr. Gerson Vilca Ayllon",
      destino_recomendado: "Observación de Emergencia / Revaloración",
      revaloracion_indicada: "Sí (en 2-4 horas)",
      interconsulta_psiquiatria: "No aplica",
      analisis_toxicologico: "Paciente transferido de Huaral por intoxicación aguda por Metamidofos. Sialorrea, miosis reactiva, fasciculaciones aisladas.",
      plan_sugerencias: "Titulación de Atropina EV en bolos hasta atropinización clínica completa, Pralidoxima 1g EV cada 6 horas por 48 horas, monitoreo continuo de signos vitales."
    },
    {
      case_id: "HNCH-CE-20261006-4003",
      modalidad: "CONSULTORIO_EXTERNO",
      fecha_hora_registro: "2026-10-06T01:40:00.000Z",
      usuario_registro: "gvilca",
      nombre_usuario_registro: "Dr. Gerson Vilca Ayllon",
      fecha_hora_generacion_pdf: "2026-10-06T01:40:00.000Z",
      dni_paciente: "41829035",
      dni: "41829035",
      numero_documento: "41829035",
      nombre_paciente: "ALARCÓN BENÍTEZ, HÉCTOR GONZALO",
      historia_clinica: "2026-78410",
      edad_anios: 36,
      sexo: "Masculino",
      telefono_paciente: "987654321",
      ocupacion: "Trabajador Agrícola y Fumigador",
      agente_principal: "Plaguicida Organofosforado (Metamidofos 600)",
      grupo_toxico: "Plaguicidas e Insecticidas",
      via_exposicion: "Control y seguimiento post-alta hospitalaria",
      diagnostico_1: "Efecto tóxico de plaguicidas organofosforados y carbamatos",
      cie10_1: "T60.0",
      certeza_dx_1: "Confirmado",
      diagnostico_2: "Examen de seguimiento consecutivo a tratamiento médico",
      cie10_2: "Z09.0",
      certeza_dx_2: "Confirmado",
      medico_evaluador: "Dr. Gerson Vilca Ayllon",
      medico_unidad_evaluador: "Dr. Gerson Vilca Ayllon",
      cmp_evaluador: "78491",
      rne_evaluador: "35120",
      destino_final: "Alta médica definitiva toxicológica",
      conclusion_destino: "Alta con aptitud laboral restringida",
      pss_puntaje_calculado: 0,
      pss: 0,
      plan_manejo: "Colinesterasa de control en 5,400 U/L (recuperación satisfactoria). Examen neurológico normal sin signos de neuropatía retardada. Restricción de agroquímicos x 30 días."
    },
    {
      case_id: "HNCH-EVO-20261104-5001",
      id: "HNCH-EVO-20261104-5001",
      modalidad: "NOTA_EVOLUCION",
      fecha_hora_registro: "2026-11-04T13:45:00.000Z",
      fecha_evolucion: "2026-11-04",
      hora_evolucion: "08:45",
      usuario_registro: "gvilca",
      nombre_usuario_registro: "Dr. Gerson Vilca Ayllon",
      fecha_hora_generacion_pdf: "2026-11-04T13:45:00.000Z",
      nombre_archivo_pdf: "20261104_EVO_INFORME_43918205_MENDOZA.pdf",
      pdf_filename: "20261104_EVO_INFORME_43918205_MENDOZA.pdf",
      subcarpeta_pdf: "Nota Evolución/Generacion PDF Nota Evolucion",
      edad_anios: "38",
      sexo: "Masculino",
      cama: "18",
      cama_ubicacion: "18",
      dni_paciente: "43918205",
      dni: "43918205",
      numero_documento: "43918205",
      nombre_paciente: "MENDOZA SALAZAR, ROBERTO CARLOS",
      historia_clinica: "2026-94815",
      dia_evolucion: "Día 2 de Hospitalización",
      subjetivo_s: "Paciente en su 2do día de hospitalización por intoxicación aguda por carbamatos (Metomilo). Refiere marcada mejoría clínica respecto al ingreso; niega sialorrea, niega náuseas, vómitos o dolor abdominal. Refiere adecuada tolerancia a líquidos orales claros y descanso nocturno reparador sin disnea ni fasciculaciones.",
      sv_pa: "118/74",
      pas: "118",
      pad: "74",
      sv_fc: "76",
      fc: "76",
      sv_fr: "17",
      fr: "17",
      sv_temp: "36.7",
      temperatura: "36.7",
      sv_sato2: "98",
      spo2: "98",
      sv_fio2: "21",
      fio2: "21",
      sv_peso: "71.5",
      peso_kg: "71.5",
      sv_glasgow: "15/15",
      gcs: "15/15",
      bh_acumulado_prev: "+380",
      bh_egresos: "1920",
      bh_total: "+240",
      ef_neurologico: "Lúcido, orientado en tiempo, espacio y persona (LOTEP), Glasgow 15/15, pupilas isocóricas 3 mm fotorreactivas, sin fasciculaciones ni déficit motor.",
      ef_orofaringe: "Mucosas orales húmedas, rosadas, sin sialorrea ni lesiones cáusticas.",
      ef_cardiovascular: "Ruidos cardíacos rítmicos, regulares, de buen tono e intensidad, no soplos, pulsos periféricos simétricos.",
      ef_respiratorio: "Murmullo vesicular pasa bien en ambos campos pulmonares, sin roncantes ni sibilantes, sin broncorrea.",
      ef_abdomen: "Blando, depresible, no doloroso a la palpación superficial ni profunda, ruidos hidroaéreos normoactivos.",
      ef_gu_diuresis: "Diuresis espontánea conservada clara: 1450 mL/24h (flujo urinario 0.84 mL/kg/h).",
      ef_extremidades_piel: "Piel tibia, normocrómica, elástica, llenado capilar < 2 segundos, sin edemas periféricos.",
      lab_hb: "14.1",
      hemoglobina: "14.1",
      lab_hto: "42.5",
      lab_plaquetas: "238000",
      plaquetas: "238000",
      lab_leuc: "8200",
      leucocitos: "8200",
      lab_pcr: "3.8",
      lab_hgt: "96",
      lab_na: "140",
      lab_k: "4.2",
      lab_cl: "104",
      lab_ca: "9.4",
      aga_ph: "7.41",
      aga_pco2: "37.8",
      aga_hco3: "24.1",
      aga_eb: "-0.4",
      aga_lactato: "1.10",
      lab_pafi: "395",
      lab_urea: "28",
      urea: "28",
      lab_creatinina: "0.86",
      creatinina: "0.86",
      lab_otros: "Colinesterasa sérica de control: 5,920 U/L (en ascenso progresivo) | EKG: Ritmo sinusal FC 76 lpm, QTc 408 ms.",
      analisis_a: "Paciente varón de 38 años en su 2do día de evolución hospitalaria por intoxicación aguda por carbamato (Metomilo), cursando con resolución completa del toxíndrome colinérgico tras destete exitoso de atropina hace 18 horas. Hemodinámicamente estable, ventilando espontáneamente a FiO2 ambiental con PaFi 395, equilibrio ácido-base compensado (pH 7.41, lactato 1.10 mmol/L), función renal preservada (Cr 0.86 mg/dL) y recuperación progresiva de actividad de colinesterasa sérica (5,920 U/L). Sin signos de síndrome intermedio ni compromiso neurológico.",
      analisis_toxicologico: "Paciente varón de 38 años en su 2do día de evolución hospitalaria por intoxicación aguda por carbamato (Metomilo), cursando con resolución completa del toxíndrome colinérgico tras destete exitoso de atropina hace 18 horas. Hemodinámicamente estable, ventilando espontáneamente a FiO2 ambiental con PaFi 395, equilibrio ácido-base compensado (pH 7.41, lactato 1.10 mmol/L), función renal preservada (Cr 0.86 mg/dL) y recuperación progresiva de actividad de colinesterasa sérica (5,920 U/L). Sin signos de síndrome intermedio ni compromiso neurológico.",
      diagnostico_1: "Efecto tóxico de plaguicidas organofosforados y carbamatos",
      cie10_1: "T60.0",
      certeza_dx_1: "Definitivo (D)",
      diagnostico_2: "Autointoxicación accidental por exposición a plaguicidas",
      cie10_2: "X48",
      certeza_dx_2: "Definitivo (D)",
      agente_principal: "Plaguicida Carbamato (Metomilo)",
      plan_p: "1. Dieta blanda hipograsa + líquidos orales a voluntad.\n2. ClNa 0.9% 1000 mL EV a 60 mL/h (mantener vía salinizada según tolerancia oral).\n3. Omeprazol 40 mg EV cada 24 horas.\n4. Suspendida infusión de Atropina; vigilancia clínica de frecuencia cardíaca, diámetro pupilar y auscultación pulmonar cada 4 horas.\n5. Control de signos vitales y balance hídrico estricto.\n6. Evaluación por psiquiatría / salud mental y preparación de alta médica toxicológica en 24 horas con control por Consultorio Externo CIAT.",
      plan_sugerencia_texto: "1. Dieta blanda hipograsa + líquidos orales a voluntad.\n2. ClNa 0.9% 1000 mL EV a 60 mL/h (mantener vía salinizada según tolerancia oral).\n3. Omeprazol 40 mg EV cada 24 horas.\n4. Suspendida infusión de Atropina; vigilancia clínica de frecuencia cardíaca, diámetro pupilar y auscultación pulmonar cada 4 horas.\n5. Control de signos vitales y balance hídrico estricto.\n6. Evaluación por psiquiatría / salud mental y preparación de alta médica toxicológica en 24 horas con control por Consultorio Externo CIAT.",
      recomendacion_principal: "1. Dieta blanda hipograsa + líquidos orales a voluntad.",
      destino_final: "Cama 18 (Día 2 de Hospitalización)",
      nota_familiar: "Se informa detalladamente al familiar presente sobre el padecimiento actual, respuesta favorable al manejo médico, evolución hemodinámica y pronóstico de su familiar. Asimismo, se informa que la evolución no se encuentra exenta de complicaciones, absolviéndose dudas e interrogantes a entera satisfacción.",
      medico_evaluador: "Dr. Gerson Vilca Ayllon",
      medico_unidad_evaluador: "Dr. Gerson Vilca Ayllon",
      cmp_evaluador: "78491",
      rne_evaluador: "35120",
      familiar_responsable: "SALAZAR VÁSQUEZ, MARÍA ELENA (Madre)",
      familiar_a_cargo: "SALAZAR VÁSQUEZ, MARÍA ELENA (Madre)",
      dni_firmante: "09482716"
    }
  ];

  const MotorAlmacenamiento = {
    // Claves y Configuración
    STORAGE_KEY,
    DRAFT_KEY,
    META_KEY,
    CUSTOM_KEY,
    MEDICOS_KEY,
    DELETED_CASES_KEY,
    obtenerCasosEliminados,
    registrarCasoEliminado,
    MICROSERVICE_URL,
    MICROSERVICE_TOKEN,
    APP_VERSION,
    CASOS_BASE_OPERATIVOS,
    escapeHtml,
    obtenerFechaLocalISO,
    normalizarRegistro,
    CORRELATIVOS_KEY,
    CORRELATIVOS_CONFIG_KEY,
    esAdministradorActivo,
    generarIdCaso,
    generarNombreArchivoPdf,
    formatearNumeroCorrelativo,
    formatearCodigoCorrelativo,
    obtenerSiguienteCorrelativo,
    sincronizarCorrelativosDesdeCasos,

    /**
     * Devuelve el estado actual de numeración/correlativos para las 4 modalidades.
     */
    obtenerConfiguracionNumeracion: function () {
      const casos = this.obtenerCasos();
      const maxEnCasos = calcularMaximosDesdeCasos(casos);
      const actuales = sincronizarCorrelativosDesdeCasos(casos, null, true);
      const cfg = leerConfigCorrelativos();
      const siguientes = {};
      const codigosSiguientes = {};
      MODALIDADES_CORRELATIVAS.forEach(k => {
        const cur = Number.isFinite(parseInt(actuales[k], 10)) && parseInt(actuales[k], 10) >= 0 ? parseInt(actuales[k], 10) : 0;
        actuales[k] = cur;
        siguientes[k] = cur + 1;
        codigosSiguientes[k] = formatearCodigoCorrelativo(k, cur + 1);
      });
      return {
        digitos: cfg.digitos,
        prefijos: { ...cfg.prefijos },
        correlativos: { ...actuales },
        max_en_casos: maxEnCasos,
        siguientes,
        codigos_siguientes: codigosSiguientes,
        override_manual: { ...cfg.override_manual }
      };
    },

    /**
     * Modifica la numeración personalizada por modalidad (EXCLUSIVO ADMINISTRADOR).
     */
    guardarConfiguracionNumeracion: function (opciones) {
      if (!esAdministradorActivo()) {
        return { ok: false, error: "Acceso denegado: solo el usuario Administrador puede modificar la numeración." };
      }
      if (!opciones || typeof opciones !== "object") {
        return { ok: false, error: "Parámetros de numeración inválidos." };
      }

      const cfg = leerConfigCorrelativos();
      const map = leerCorrelativos();
      const casos = this.obtenerCasos();
      const maxEnCasos = calcularMaximosDesdeCasos(casos);

      if (opciones.digitos !== undefined) {
        const d = parseInt(opciones.digitos, 10);
        if (!Number.isFinite(d) || d < 3 || d > 6) {
          return { ok: false, error: "La cantidad de dígitos debe estar entre 3 y 6." };
        }
        cfg.digitos = d;
      }

      if (opciones.prefijos && typeof opciones.prefijos === "object") {
        MODALIDADES_CORRELATIVAS.forEach(k => {
          if (opciones.prefijos[k] !== undefined) {
            const p = String(opciones.prefijos[k] || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
            if (p) cfg.prefijos[k] = p.slice(0, 16);
          }
        });
      }

      if (opciones.correlativos && typeof opciones.correlativos === "object") {
        for (const k of MODALIDADES_CORRELATIVAS) {
          if (opciones.correlativos[k] !== undefined) {
            const val = parseInt(opciones.correlativos[k], 10);
            if (!Number.isFinite(val) || val < 0 || val > 999999) {
              return { ok: false, error: `Valor de numeración inválido para ${k} (debe ser un entero entre 0 y 999999).` };
            }
            map[k] = val;
            cfg.override_manual[k] = true;
          }
        }
      }

      guardarCorrelativos(map);
      guardarConfigCorrelativos(cfg);

      try { this.sincronizarConMicroservicio(casos, "configuracion_numeracion_admin"); } catch (e) {}

      return {
        ok: true,
        configuracion: this.obtenerConfiguracionNumeracion(),
        advertencia_menores: MODALIDADES_CORRELATIVAS.filter(k => (map[k] || 0) < (maxEnCasos[k] || 0))
      };
    },

    /**
     * Restaura la numeración al modo automático sincronizado con los casos existentes (EXCLUSIVO ADMINISTRADOR).
     */
    restaurarNumeracionAutomatica: function () {
      if (!esAdministradorActivo()) {
        return { ok: false, error: "Acceso denegado: solo el usuario Administrador puede modificar la numeración." };
      }
      const casos = this.obtenerCasos();
      const maxEnCasos = calcularMaximosDesdeCasos(casos);
      const cfg = leerConfigCorrelativos();
      MODALIDADES_CORRELATIVAS.forEach(k => {
        cfg.override_manual[k] = false;
      });
      guardarConfigCorrelativos(cfg);
      guardarCorrelativos(maxEnCasos);
      try { this.sincronizarConMicroservicio(casos, "restauracion_numeracion_automatica"); } catch (e) {}
      return { ok: true, configuracion: this.obtenerConfiguracionNumeracion() };
    },

    /**
     * Obtiene todos los casos guardados en el almacenamiento local.
     * Solo inicializa con CASOS_BASE_OPERATIVOS si la clave no existe en absoluto (es null).
     * Excluye obligatoriamente cualquier caso cuyo case_id o id esté registrado en DELETED_CASES_KEY.
     * @returns {Array} Colección de registros de pacientes
     */
    obtenerCasos: function () {
      try {
        const eliminados = new Set(obtenerCasosEliminados());
        const raw = localStorage.getItem(STORAGE_KEY);
        let lista = [];

        if (raw === null) {
          // Primera inicialización del sistema: la clave no existe en absoluto en localStorage
          lista = CASOS_BASE_OPERATIVOS.map(normalizarRegistro).filter(Boolean);
          const filtrados = lista.filter(c => {
            const cId = String(c.case_id || "").trim();
            const id = String(c.id || "").trim();
            return (!cId || !eliminados.has(cId)) && (!id || !eliminados.has(id));
          });
          this.guardarCasos(filtrados, { motivo: "inicializacion_base", sincronizarMicroservicio: false });
          return filtrados;
        }

        // Si la clave ya existe (incluso array vacío [] o con registros), NO volver a fusionar CASOS_BASE_OPERATIVOS
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          lista = parsed.map(normalizarRegistro).filter(Boolean);
        } else if (Array.isArray(parsed?.records)) {
          lista = parsed.records.map(normalizarRegistro).filter(Boolean);
        } else if (Array.isArray(parsed?.registros)) {
          lista = parsed.registros.map(normalizarRegistro).filter(Boolean);
        }

        // Semilla única del caso de prueba de Nota de Evolución (HNCH-EVO-20261104-5001)
        // Semilla automática desactivada en producción (HNCH-EVO-20261104-5001)
        if (false) {
          localStorage.setItem("HNCH_EVO_DEMO_5001_SEEDED", "true");
          const casoEvoDemo = CASOS_BASE_OPERATIVOS.find(x => x.case_id === "HNCH-EVO-20261104-5001");
          if (casoEvoDemo && !eliminados.has("HNCH-EVO-20261104-5001") && !lista.some(x => x.case_id === "HNCH-EVO-20261104-5001")) {
            lista.unshift(normalizarRegistro(casoEvoDemo));
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(lista)); } catch (e) {}
          }
        }
        // Excluir obligatoriamente cualquier caso cuyo case_id o id esté registrado en DELETED_CASES_KEY
        return lista.filter(c => {
          const cId = String(c.case_id || "").trim();
          const id = String(c.id || "").trim();
          return (!cId || !eliminados.has(cId)) && (!id || !eliminados.has(id));
        });
      } catch (err) {
        console.error("Error al leer casos de localStorage:", err);
        return [];
      }
    },

    /**
     * Guarda la colección completa de casos en localStorage y sincroniza con el microservicio
     * @param {Array} registros Casos a guardar
     * @param {Object} opciones { sincronizarMicroservicio: boolean, motivo: string }
     */
    guardarCasos: function (registros, opciones = {}) {
      if (!Array.isArray(registros)) return false;
      const sinc = opciones.sincronizarMicroservicio !== false;
      const motivo = opciones.motivo || "guardado_general";

      try {
        const payload = JSON.stringify(registros);
        localStorage.setItem(STORAGE_KEY, payload);
        localStorage.setItem(META_KEY, JSON.stringify({
          version: APP_VERSION,
          modificado: new Date().toISOString(),
          conteo: registros.length,
          bytes: new Blob([payload]).size
        }));

        // Notificar suscriptores
        suscriptores.forEach(fn => {
          try { fn(registros); } catch (e) { console.error(e); }
        });

        // Sincronización asíncrona no bloqueante con microservicio local (puerto 8765)
        if (sinc) {
          this.sincronizarConMicroservicio(registros, motivo).catch(() => {});
        }

        return true;
      } catch (err) {
        console.error("Error al guardar casos en localStorage:", err);
        if (err && (err.name === "QuotaExceededError" || err.code === 22 || String(err).toLowerCase().includes("quota"))) {
          try { alert("⚠️ Almacenamiento local lleno (límite del navegador alcanzado). Exporte un respaldo JSON en 'Respaldo y Configuración' o reduzca anexos fotográficos antes de guardar nuevos casos."); } catch (e) {}
        }
        return false;
      }
    },

    /**
     * Busca un caso específico por ID interno, número de caso o historia clínica
     */
    obtenerCasoPorId: function (id) {
      if (!id) return null;
      const idBuscado = String(id).trim();
      const casos = this.obtenerCasos();
      return casos.find(c =>
        c.case_id === idBuscado ||
        c.id === idBuscado ||
        c.numero_caso === idBuscado ||
        c.historia_clinica === idBuscado
      ) || null;
    },

    /**
     * Inserta o actualiza un caso individual
     */
    guardarCaso: function (caso) {
      if (!caso || typeof caso !== "object") return false;
      const norm = normalizarRegistro(caso);
      norm.fecha_ultima_modificacion = new Date().toISOString();

      const casos = this.obtenerCasos();
      const idx = casos.findIndex(c => c.case_id === norm.case_id);
      if (idx >= 0 && sonPacientesDistintos(casos[idx], norm)) {
        // Protección anti-sobrescritura: el case_id pertenecía a otro paciente distinto; generar nuevo ID único
        const nuevoId = generarIdCaso(prefijoPorModalidad(norm.modalidad));
        norm.case_id = nuevoId;
        norm.id = nuevoId;
        norm.numero_correlativo = obtenerSiguienteCorrelativo(norm.modalidad, casos);
        norm.codigo_correlativo = formatearCodigoCorrelativo(norm.modalidad, norm.numero_correlativo);
        caso.case_id = nuevoId;
        caso.id = nuevoId;
        caso.numero_correlativo = norm.numero_correlativo;
        caso.codigo_correlativo = norm.codigo_correlativo;
        casos.unshift(norm);
        return this.guardarCasos(casos, { motivo: "actualizacion_caso" });
      }
      if (idx >= 0) {
        if (casos[idx].numero_correlativo && !norm.numero_correlativo) {
          norm.numero_correlativo = casos[idx].numero_correlativo;
          caso.numero_correlativo = norm.numero_correlativo;
        }
        if (casos[idx].codigo_correlativo && !norm.codigo_correlativo) {
          norm.codigo_correlativo = casos[idx].codigo_correlativo;
          caso.codigo_correlativo = norm.codigo_correlativo;
        }
      } else if (!norm.numero_correlativo) {
        norm.numero_correlativo = obtenerSiguienteCorrelativo(norm.modalidad, casos);
        caso.numero_correlativo = norm.numero_correlativo;
      }
      if (norm.numero_correlativo && !norm.codigo_correlativo) {
        norm.codigo_correlativo = formatearCodigoCorrelativo(norm.modalidad, norm.numero_correlativo);
        caso.codigo_correlativo = norm.codigo_correlativo;
      }

      if (idx >= 0) {
        casos[idx] = { ...casos[idx], ...norm };
      } else {
        casos.unshift(norm);
      }

      return this.guardarCasos(casos, { motivo: "actualizacion_caso" });
    },

    /**
     * Elimina definitivamente un caso por su ID de la base operativa,
     * dispara la eliminación física del archivo PDF al microservicio,
     * purga de localStorage y registra en la lista de exclusión definitiva.
     * @param {string} caseId ID del caso a eliminar
     * @returns {boolean} True si se eliminó exitosamente
     */
    eliminarCaso: function (caseId) {
      if (!caseId) return false;
      const idBuscado = String(caseId).trim();
      if (!idBuscado) return false;

      // Obtener casos actuales sin volver a fusionar
      let casosActuales = [];
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw !== null) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) casosActuales = parsed.map(normalizarRegistro).filter(Boolean);
          else if (Array.isArray(parsed?.records)) casosActuales = parsed.records.map(normalizarRegistro).filter(Boolean);
          else if (Array.isArray(parsed?.registros)) casosActuales = parsed.registros.map(normalizarRegistro).filter(Boolean);
        } catch {
          casosActuales = this.obtenerCasos();
        }
      } else {
        casosActuales = CASOS_BASE_OPERATIVOS.map(normalizarRegistro).filter(Boolean);
      }

      const casoEncontrado = casosActuales.find(c => {
        const cId = String(c.case_id || "").trim();
        const id = String(c.id || "").trim();
        return cId === idBuscado || id === idBuscado;
      });

      // 1. Antes de purgar el caso, leer sus metadatos y disparar la orden sistemática de eliminación física al microservicio
      const dniVal = casoEncontrado ? (casoEncontrado.dni_paciente || casoEncontrado.dni || casoEncontrado.numero_documento || "") : "";
      const modVal = casoEncontrado ? (casoEncontrado.modalidad || "") : "";
      const subcarpetaVal = modVal ? this.obtenerSubcarpetaPdf(modVal) : "";
      const filenameVal = casoEncontrado ? (casoEncontrado.nombre_archivo_pdf || casoEncontrado.pdf_filename || "") : "";

      fetch(`${MICROSERVICE_URL}/deletepdf`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: MICROSERVICE_TOKEN,
          case_id: idBuscado,
          dni: dniVal,
          modalidad: modVal,
          filename: filenameVal,
          subcarpeta: subcarpetaVal
        })
      }).then(r => r.json()).then(data => {
        const archivosBorrados = data.eliminados || data.deleted_files;
        if (data && data.ok && Array.isArray(archivosBorrados) && archivosBorrados.length > 0) {
          console.info(`[MotorAlmacenamiento] PDFs eliminados físicamente para caso ${idBuscado}:`, archivosBorrados);
        }
      }).catch(err => console.warn("Servicio de borrado físico:", err));

      // 2. Guardar registro en la papelera histórica de seguridad para futura recuperación
      if (casoEncontrado) {
        try {
          const TRASH_KEY = "HNCH_TOX_PAPELERA_HISTORICO";
          const rawTrash = localStorage.getItem(TRASH_KEY);
          let papelera = rawTrash ? JSON.parse(rawTrash) : [];
          if (!Array.isArray(papelera)) papelera = [];
          const cId = String(casoEncontrado.case_id || "").trim();
          const id = String(casoEncontrado.id || "").trim();
          const yaExiste = papelera.some(p => (cId && String(p.case_id || "").trim() === cId) || (id && String(p.id || "").trim() === id));
          if (!yaExiste) {
            papelera.unshift({
              ...casoEncontrado,
              _fecha_eliminacion: new Date().toISOString(),
              _eliminado_por: (typeof Autenticacion !== "undefined" && Autenticacion.obtenerSesionActual?.()?.username) || "admin"
            });
            if (papelera.length > 500) papelera.pop();
            localStorage.setItem(TRASH_KEY, JSON.stringify(papelera));
          }
        } catch (eTrash) {
          console.warn("[MotorAlmacenamiento] Registro en papelera histórica:", eTrash);
        }
      }

      // 3. Registrar en la lista de exclusión definitiva
      registrarCasoEliminado(idBuscado);
      if (casoEncontrado) {
        if (casoEncontrado.case_id) registrarCasoEliminado(String(casoEncontrado.case_id).trim());
        if (casoEncontrado.id) registrarCasoEliminado(String(casoEncontrado.id).trim());
      }

      // 3. Filtrar y remover el caso tanto de localStorage["HNCH_TOX_OPERATIONAL_DB"] como de la memoria
      const eliminadosSet = new Set(obtenerCasosEliminados());
      const filtrados = casosActuales.filter(c => {
        const cId = String(c.case_id || "").trim();
        const id = String(c.id || "").trim();
        return cId !== idBuscado && id !== idBuscado && (!cId || !eliminadosSet.has(cId)) && (!id || !eliminadosSet.has(id));
      });

      // 4. Guardar la lista filtrada y retornar true
      this.guardarCasos(filtrados, { motivo: "eliminacion_caso" });
      return true;
    },

    /**
     * Guarda un borrador temporal de trabajo
     */
    guardarBorrador: function (datosFormulario) {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({
          datos: datosFormulario,
          fecha: new Date().toISOString()
        }));
        return true;
      } catch {
        return false;
      }
    },

    /**
     * Recupera el borrador temporal si existe
     */
    obtenerBorrador: function () {
      try {
        const raw = localStorage.getItem(DRAFT_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    },

    /**
     * Limpia el borrador temporal
     */
    limpiarBorrador: function () {
      localStorage.removeItem(DRAFT_KEY);
    },

    /**
     * Suscripción a cambios de la base de datos
     */
    suscribirCambios: function (callback) {
      if (typeof callback === "function" && !suscriptores.includes(callback)) {
        suscriptores.push(callback);
      }
      return () => {
        const i = suscriptores.indexOf(callback);
        if (i >= 0) suscriptores.splice(i, 1);
      };
    },

    /* ==========================================================================
       CONEXIÓN CON MICROSERVICIO LOCAL (PUERTO 8765)
       ========================================================================== */

    /**
     * Verifica la disponibilidad del microservicio local
     */
    verificarMicroservicio: async function () {
      try {
        const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timeoutId = controller ? setTimeout(() => controller.abort(), 600) : null;
        const res = await fetch(`${MICROSERVICE_URL}/health`, {
          method: "GET",
          cache: "no-store",
          signal: controller ? controller.signal : undefined
        });
        if (timeoutId) clearTimeout(timeoutId);
        if (!res.ok) return { online: false, error: `HTTP ${res.status}` };
        const data = await res.json().catch(() => ({}));
        const online = data?.ok === true;
        if (online) {
          // Al conectarse el microservicio, disparar conciliación sistemática de huérfanos
          this.conciliarArchivosFisicos().catch(() => {});
        }
        return { online, carpeta: data?.folder || "" };
      } catch (err) {
        return { online: false, error: err.message || "Microservicio no disponible" };
      }
    },

    /**
     * Rutina sistemática de reconciliación (autolimpieza de PDFs huérfanos).
     * Envía la lista de casos activos y casos eliminados al microservicio local para escanear
     * las carpetas oficiales de los 3 módulos clínicos, purgando automáticamente cualquier archivo
     * PDF residual perteneciente a un caso previamente eliminado o huérfano.
     * @returns {Promise<Object>} Resultado de la reconciliación física
     */
    conciliarArchivosFisicos: async function () {
      const casosActivos = this.obtenerCasos().map(c => c.case_id || c.id).filter(Boolean);
      const eliminados = this.obtenerCasosEliminados();

      try {
        const payload = {
          token: MICROSERVICE_TOKEN,
          casos_activos: casosActivos,
          casos_eliminados: eliminados
        };

        const res = await fetch(`${MICROSERVICE_URL}/reconcile`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });

        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.ok) {
          const depurados = data.eliminados || data.deleted_files || [];
          if (depurados.length > 0) {
            console.info(`[MotorAlmacenamiento] Reconciliación física: purgado(s) ${depurados.length} archivo(s) PDF huérfano(s) del disco:`, depurados);
          }
          return { ok: true, eliminados: depurados, deleted_count: depurados.length, ...data };
        } else {
          return { ok: false, error: data?.error || `HTTP ${res.status}` };
        }
      } catch (err) {
        console.warn("[MotorAlmacenamiento] Microservicio no disponible para reconciliación:", err.message);
        return { ok: false, error: err.message };
      }
    },

    /**
     * Consulta el estado del respaldo físico atómico (Base_Toxicovigilancia_LATEST.json)
     */
    obtenerEstadoRespaldoFisico: async function () {
      try {
        const res = await fetch(`${MICROSERVICE_URL}/backupstatus`, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=UTF-8" },
          body: JSON.stringify({ token: MICROSERVICE_TOKEN })
        });
        if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
        return await res.json();
      } catch (err) {
        return { ok: false, error: err.message || "Microservicio no responde" };
      }
    },

    /**
     * Envía la colección de casos para respaldo físico atómico en el microservicio
     */
    sincronizarConMicroservicio: async function (registros, motivo = "sincronizacion") {
      const records = registros || this.obtenerCasos();
      const payload = {
        token: MICROSERVICE_TOKEN,
        version: APP_VERSION,
        reason: motivo,
        count: records.length,
        correlativos: sincronizarCorrelativosDesdeCasos(records),
        correlativos_config: leerConfigCorrelativos(),
        records: records,
        metadata: {
          generated: new Date().toISOString(),
          storage_key: STORAGE_KEY,
          app_version: APP_VERSION
        }
      };

      try {
        const res = await fetch(`${MICROSERVICE_URL}/backupdb`, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=UTF-8" },
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        return { ok: res.ok && data?.ok === true, data };
      } catch (err) {
        return { ok: false, error: err.message || "Fallo de conexión" };
      }
    },

    /**
     * Recupera la base física directamente del microservicio local
     */
    recuperarDesdeMicroservicio: async function () {
      try {
        const res = await fetch(`${MICROSERVICE_URL}/backupread`, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=UTF-8" },
          body: JSON.stringify({ token: MICROSERVICE_TOKEN })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!data || !data.ok || !Array.isArray(data.records)) {
          throw new Error(data?.error || "Respaldo físico inválido o ausente");
        }

        const entrantes = data.records;
        const actuales = this.obtenerCasos();
        const fusionados = fusionarColecciones(actuales, entrantes);
        if (data?.correlativos_config && typeof data.correlativos_config === "object") {
          guardarConfigCorrelativos({ ...leerConfigCorrelativos(), ...data.correlativos_config });
        }
        sincronizarCorrelativosDesdeCasos(fusionados, data?.correlativos || null);
        this.guardarCasos(fusionados, { sincronizarMicroservicio: false });

        return {
          ok: true,
          recuperados: entrantes.length,
          total: fusionados.length,
          ruta: data.path
        };
      } catch (err) {
        return { ok: false, error: err.message || "No se pudo leer el respaldo físico" };
      }
    },

    /**
     * Solicita al microservicio la generación desatendida de un PDF oficial con Edge Headless
     */
    generarPdfMicroservicio: async function (htmlContenido, nombreArchivo, subcarpeta = "", abrirAlFinalizar = true) {
      if (!htmlContenido || !nombreArchivo) {
        return { ok: false, error: "Contenido HTML o nombre de archivo ausente" };
      }

      const payload = {
        token: MICROSERVICE_TOKEN,
        html: htmlContenido,
        filename: nombreArchivo,
        folder: subcarpeta,
        open_after: Boolean(abrirAlFinalizar)
      };

      try {
        const res = await fetch(`${MICROSERVICE_URL}/savepdf`, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=UTF-8" },
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || `HTTP ${res.status}`);
        }
        return { ok: true, ruta: data.path, nombre: data.filename };
      } catch (err) {
        return { ok: false, error: err.message || "Error al generar PDF" };
      }
    },

    /**
     * Determina la subcarpeta de destino para el informe PDF según la modalidad del caso
     */
    obtenerSubcarpetaPdf: function (modalidad) {
      const m = String(modalidad || "").toLowerCase();
      if (m.includes("tele")) return "Teleinterconsulta/Generacion PDF Teleinterconsulta";
      if (m.includes("evolucion") || m.includes("evolución") || m.includes("evo")) return "Nota Evolución/Generacion PDF Nota Evolucion";
      if (m.includes("consultorio") || m.includes("ambulatorio")) return "Consultorio Externo/Generacion PDF Consultorio Externo";
      return "Interconsulta/Generacion PDF Interconsulta";
    },

    /**
     * Construye el documento HTML oficial con formato de impresión médica HNCH CIAT
     */
    generarHtmlImpresionCaso: function (caso) {
      if (!caso) return "";
      if (String(caso.modalidad || "").toUpperCase().includes("EVOLUCION") || String(caso.modalidad || "").toUpperCase().includes("EVOLUCIÓN")) {
        if (typeof global.generarHtmlImpresionNotaEvolucion === "function") {
          return global.generarHtmlImpresionNotaEvolucion(caso);
        }
        return this.generarHtmlImpresionNotaEvolucionCaso(caso);
      }
      const v = (campo, defecto = "—") => caso[campo] !== undefined && caso[campo] !== null && String(caso[campo]).trim() !== "" ? escapeHtml(caso[campo]) : defecto;

      const subcarpeta = this.obtenerSubcarpetaPdf(caso.modalidad);
      const modTitulo = String(caso.modalidad || "INTERCONSULTA HOSPITALARIA").toUpperCase();
      const fechaDoc = caso.fecha_hora_registro ? new Date(caso.fecha_hora_registro).toLocaleString("es-PE", { dateStyle: "long", timeStyle: "short" }) : "—";

      return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>Informe Toxicológico - ${v("nombre_paciente")} (${v("case_id")})</title>
<style>
  @page { size: A4; margin: 12mm 14mm 14mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, sans-serif; font-size: 9.5pt; line-height: 1.4; color: #162033; margin: 0; padding: 10px; }
  .header-inst { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #17365d; padding-bottom: 8px; margin-bottom: 12px; }
  .header-inst h1 { font-size: 13pt; margin: 0; color: #17365d; }
  .header-inst h2 { font-size: 9.5pt; margin: 2px 0 0; color: #475569; }
  .tag-mod { display: inline-block; padding: 4px 10px; background: #eef4fb; border: 1px solid #8fb7df; border-radius: 4px; font-weight: bold; font-size: 9pt; color: #17365d; }
  .sec-title { font-size: 10pt; font-weight: bold; color: #17365d; background: #eef4fb; padding: 4px 8px; border-left: 4px solid #2f75b5; margin: 10px 0 6px; }
  table.kv { width: 100%; border-collapse: collapse; margin-bottom: 8px; font-size: 9pt; }
  table.kv th, table.kv td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; vertical-align: top; }
  table.kv th { width: 26%; background: #f8fafc; color: #334155; font-weight: 600; }
  .narrative { background: #fafafa; border: 1px solid #e2e8f0; padding: 8px 10px; border-radius: 4px; white-space: pre-wrap; font-size: 9pt; }
  .signature-box { margin-top: 24px; display: flex; justify-content: flex-end; }
  .signature-line { width: 240px; text-align: center; border-top: 1px solid #334155; padding-top: 4px; font-size: 8.5pt; }
  @media print { .no-print { display: none !important; } }
</style>
</head>
<body>
  <div class="header-inst">
    <div>
      <h1>HOSPITAL NACIONAL CAYETANO HEREDIA</h1>
      <h2>CENTRO DE INFORMACIÓN Y ASISTENCIA TOXICOLÓGICA (CIAT)</h2>
      <div style="font-size:8.5pt;color:#64748b;margin-top:2px;">Director: Dr. Moisés Torres Maure · CMP: 34120 — RNE: 18940</div>
    </div>
    <div style="text-align:right;">
      <span class="tag-mod">${modTitulo}</span>
      <div style="font-size:8pt;color:#64748b;margin-top:4px;">ID: <b>${v("case_id")}</b></div>
      <div style="font-size:8pt;color:#64748b;">${fechaDoc}</div>
    </div>
  </div>

  <div class="sec-title">1. DATOS DEL PACIENTE Y FILIACIÓN</div>
  <table class="kv">
    <tr>
      <th>Nombre Completo:</th><td><b>${v("nombre_paciente")}</b></td>
      <th>Historia Clínica / DNI:</th><td><b>${v("historia_clinica")}</b> / ${v("dni_paciente", v("dni"))}</td>
    </tr>
    <tr>
      <th>Edad / Sexo:</th><td>${v("edad_anios")} años / ${v("sexo")}</td>
      <th>Procedencia:</th><td>${v("procedencia_paciente")}</td>
    </tr>
    <tr>
      <th>Familiar / Contacto:</th><td>${v("familiar_a_cargo")} (${v("parentesco_familiar_cargo")}) - Cel: ${v("celular_familiar_cargo")}</td>
      <th>Médico Solicitante:</th><td>${v("medico_solicitante")}</td>
    </tr>
  </table>

  <div class="sec-title">2. EXPOSICIÓN Y EVALUACIÓN CLÍNICA TOXICOLÓGICA</div>
  <table class="kv">
    <tr>
      <th>Agente Principal:</th><td><b>${v("agente_principal")}</b> (Grupo: ${v("grupo_toxico")})</td>
      <th>Vía / Intencionalidad:</th><td>${v("via")} / ${v("intencionalidad")}</td>
    </tr>
    <tr>
      <th>Signos Vitales:</th>
      <td colspan="3">PA: ${v("pas")}/${v("pad")} mmHg · FC: ${v("fc")} lpm · FR: ${v("fr")} rpm · SatO₂: ${v("spo2")}% · T°: ${v("temperatura")}°C · Glasgow: ${v("gcs")}</td>
    </tr>
    <tr>
      <th>Escala PSS (Severidad):</th><td>${v("pss_descripcion_calculada", v("pss"))}</td>
      <th>Escala POP (Organofosf.):</th><td>${v("pop_severidad")} (Score: ${v("pop_score")})</td>
    </tr>
    <tr>
      <th>Escala SAD PERSONS:</th><td colspan="3">${v("sad_persons_nivel")} · Factores: ${v("sad_persons_factores_presentes")}</td>
    </tr>
  </table>

  <div class="sec-title">3. ANÁLISIS TOXICOLÓGICO INTEGRAL</div>
  <div class="narrative">${v("analisis_toxicologico", "Sin relato registrado.")}</div>

  <div class="sec-title">4. DIAGNÓSTICO Y CÓDIGOS CIE-10</div>
  <table class="kv">
    <tr>
      <th style="width:10%;">N°</th><th style="width:55%;">Diagnóstico Clínico</th><th style="width:15%;">CIE-10</th><th style="width:20%;">Certeza</th>
    </tr>
    <tr>
      <td>1 (Principal)</td><td><b>${v("diagnostico_1")}</b></td><td><b>${v("cie10_1")}</b></td><td>${v("certeza_dx_1")}</td>
    </tr>
    ${caso.diagnostico_2 ? `<tr><td>2</td><td>${v("diagnostico_2")}</td><td>${v("cie10_2")}</td><td>${v("certeza_dx_2")}</td></tr>` : ""}
    ${caso.diagnostico_3 ? `<tr><td>3</td><td>${v("diagnostico_3")}</td><td>${v("cie10_3")}</td><td>${v("certeza_dx_3")}</td></tr>` : ""}
  </table>

  <div class="sec-title">5. PLAN Y RECOMENDACIONES TOXICOLÓGICAS</div>
  <table class="kv">
    <tr>
      <th>Recomendación Principal:</th><td><b>${v("recomendacion_principal")}</b></td>
      <th>Recomendación Secundaria:</th><td>${v("recomendacion_secundaria")}</td>
    </tr>
    <tr>
      <th>Destino / Conducta:</th><td>${v("destino_final", v("recomendacion_principal"))}</td>
      <th>Revaloración Indicada:</th><td>${v("revaloracion_indicada")}</td>
    </tr>
  </table>
  <div class="narrative" style="margin-top:6px;"><b>Plan de Manejo Clínico:</b>\n${v("plan_sugerencia_texto", "Continuar monitoreo y soporte de funciones vitales.")}</div>

  <div class="signature-box">
    <div class="signature-line">
      <b>${v("medico_unidad_evaluador", "Médico Evaluador CIAT")}</b><br>
      Unidad Funcional de Toxicovigilancia<br>
      Hospital Nacional Cayetano Heredia
    </div>
  </div>
</body>
</html>`;
    },

    /**
     * Imprime o exporta a PDF un caso específico llamando al microservicio o con fallback en navegador
     */
    generarHtmlImpresionNotaEvolucionCaso: function (r) {
      const v = (val, def = "—") => (val !== undefined && val !== null && String(val).trim() !== "") ? escapeHtml(String(val).trim()) : def;
      const conU = (val, u) => {
        if (val === undefined || val === null || String(val).trim() === "") return "—";
        const s = escapeHtml(String(val).trim());
        return s.toLowerCase().includes(u.toLowerCase()) ? s : `${s} ${u}`;
      };
      const fStr = r.fecha_evolucion || (r.fecha_hora_registro ? String(r.fecha_hora_registro).slice(0, 10) : "");
      const pF = fStr.split("-");
      const fechaF = pF.length === 3 ? `${pF[2]}/${pF[1]}/${pF[0]}` : (fStr || "—");
      const horaF = r.hora_evolucion ? `${r.hora_evolucion} hrs` : "—";
      const edadF = r.edad_anios ? `${r.edad_anios} años` : "—";
      const camaLimpia = String(r.cama || r.cama_ubicacion || "").replace(/^(servicio|cama)[:\s-]*/i, "").trim() || "—";
      const dxFilas = [];
      for (let i = 1; i <= 4; i++) {
        if (r[`diagnostico_${i}`] || r[`cie10_${i}`]) {
          dxFilas.push(`<tr><td>${v(r[`diagnostico_${i}`])}</td><td style="text-align:center;font-weight:bold;">${v(r[`cie10_${i}`])}</td><td style="text-align:center;">${v(r[`certeza_dx_${i}`], "Definitivo (D)")}</td></tr>`);
        }
      }
      if (!dxFilas.length) dxFilas.push(`<tr><td colspan="3" style="text-align:center;">—</td></tr>`);
      const cmpRne = [r.cmp_evaluador ? `CMP: ${r.cmp_evaluador}` : "", r.rne_evaluador ? `RNE: ${r.rne_evaluador}` : ""].filter(Boolean).join(" — ");
      return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Nota de Evolución - ${v(r.nombre_paciente)}</title>
<style>
  @page { size: A4 portrait; margin: 7mm 10mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; color-adjust: exact !important; }
  html, body { font-family: Arial, Helvetica, sans-serif; font-size: 9pt; color: #000; background: #fff; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  .sheet-a4 { width: 100%; max-width: 190mm; margin: 0 auto; padding: 2mm 0; page-break-after: avoid; break-after: avoid; }
  .header-table { width: 100%; border-collapse: collapse; border-bottom: 2px solid #0b2545; padding-bottom: 4px; margin-bottom: 4px; }
  .header-title-center { text-align: center; line-height: 1.2; padding: 2px 0; }
  .header-title-center h3 { font-size: 11pt; font-weight: bold; color: #0b2545; text-transform: uppercase; }
  .header-title-center h4 { font-size: 9pt; font-weight: bold; color: #17365d; margin: 1px 0; }
  .doc-banner { background-color: #17365d !important; color: #fff !important; border: 1.5px solid #0b2545; text-align: center; font-size: 10pt; font-weight: bold; padding: 3px 0; margin: 4px 0 6px; border-radius: 2px; text-transform: uppercase; }
  .table-section { width: 100%; border-collapse: collapse; margin-bottom: 4px; font-size: 8pt; }
  .table-section th, .table-section td { border: 1px solid #64748b; padding: 2.5px 5px; vertical-align: middle; }
  .th-sub { background-color: #f1f5f9 !important; font-weight: bold; font-size: 7.5pt; color: #1e293b; }
  .lbl { font-weight: bold; color: #1e293b; font-size: 7.5pt; text-transform: uppercase; }
  .val { color: #000; font-size: 8pt; }
  .soap-box { border: 1px solid #64748b; margin-bottom: 4px; border-radius: 2px; page-break-inside: avoid; break-inside: avoid; }
  .soap-header { background-color: #e2e8f0 !important; font-weight: bold; font-size: 8pt; color: #0b2545; padding: 2.5px 6px; border-bottom: 1px solid #64748b; text-transform: uppercase; }
  .soap-body { padding: 3px 6px; font-size: 8pt; line-height: 1.28; min-height: 24px; color: #0f172a; white-space: pre-wrap; }
  .grid-data-table { width: 100%; border-collapse: collapse; margin: 1px 0 3px; font-size: 7.8pt; text-align: center; }
  .grid-data-table th, .grid-data-table td { border: 1px solid #94a3b8; padding: 2px 4px; }
  .grid-data-table th { background-color: #f1f5f9 !important; font-weight: bold; color: #1e293b; font-size: 7.2pt; }
  .grid-data-table td { font-size: 7.8pt; font-weight: 600; color: #000; }
  .dx-table { width: 100%; border-collapse: collapse; margin-top: 2px; font-size: 7.8pt; }
  .dx-table th, .dx-table td { border: 1px solid #64748b; padding: 2px 5px; }
  .dx-table th { background-color: #f1f5f9 !important; font-weight: bold; color: #0b2545; font-size: 7.2pt; }
  .nota-familiar { font-size: 7.2pt; color: #334155; line-height: 1.2; border: 1px dashed #94a3b8; padding: 3px 6px; background-color: #fafafa !important; margin: 3px 0 4px; page-break-inside: avoid; break-inside: avoid; }
  .signatures-row { width: 100%; display: flex; justify-content: space-between; margin-top: 38px; padding: 0 20px; page-break-inside: avoid; break-inside: avoid; }
  .sign-col { width: 44%; text-align: center; border-top: 1.5px solid #000; padding-top: 4px; font-size: 7.8pt; line-height: 1.2; }
  .sign-name { font-weight: bold; font-size: 8.2pt; color: #000; }
  .sign-detail { font-size: 7.2pt; color: #334155; }
</style></head><body><div class="sheet-a4">
  <table class="header-table"><tr><td class="header-title-center"><h3>HOSPITAL NACIONAL CAYETANO HEREDIA</h3><h4>CENTRO DE INFORMACIÓN Y ASISTENCIA TOXICOLÓGICA (CIAT)</h4></td></tr></table>
  <div class="doc-banner">NOTA DE EVOLUCIÓN CLÍNICA — TOXICOLOGÍA</div>
  <table class="table-section">
    <tr>
      <td style="width:9%;" class="lbl">FECHA:</td><td style="width:13%;" class="val">${fechaF}</td>
      <td style="width:8%;" class="lbl">HORA:</td><td style="width:12%;" class="val">${horaF}</td>
      <td style="width:8%;" class="lbl">EDAD:</td><td style="width:12%;" class="val">${edadF}</td>
      <td style="width:8%;" class="lbl">SEXO:</td><td style="width:14%;" class="val">${v(r.sexo)}</td>
      <td style="width:8%;" class="lbl">CAMA:</td><td style="width:8%;" class="val"><strong>${camaLimpia}</strong></td>
    </tr>
    <tr>
      <td class="lbl">PACIENTE:</td><td class="val" colspan="5"><strong>${v(r.nombre_paciente)}</strong></td>
      <td class="lbl">DNI / DOC:</td><td class="val" colspan="3">${v(r.dni_paciente || r.dni)}</td>
    </tr>
    <tr>
      <td class="lbl" colspan="2">HISTORIA CLÍNICA:</td><td class="val" colspan="2">${v(r.historia_clinica)}</td>
      <td class="lbl" colspan="2">DÍA EVOLUCIÓN:</td><td class="val" colspan="4"><strong>${v(r.dia_evolucion)}</strong></td>
    </tr>
  </table>
  <div class="soap-box"><div class="soap-header">(S) SUBJETIVO (Anamnesis / Estado en las últimas 24 horas)</div><div class="soap-body">${v(r.subjetivo_s)}</div></div>
  <div class="soap-box"><div class="soap-header">(O) EXPLORACIÓN FÍSICA AL MOMENTO DE LA EVALUACIÓN &amp; PARÁMETROS VITALES</div><div style="padding:4px 6px;">
    <table class="grid-data-table"><thead><tr><th>PA (Presión)</th><th>FC (Pulso)</th><th>FR (Resp.)</th><th>Temp.</th><th>SatO2</th><th>FiO2</th><th>Peso</th><th>Glasgow</th></tr></thead>
    <tbody><tr><td>${conU(r.sv_pa, "mmHg")}</td><td>${conU(r.sv_fc || r.fc, "lpm")}</td><td>${conU(r.sv_fr || r.fr, "rpm")}</td><td>${conU(r.sv_temp || r.temperatura, "°C")}</td><td>${conU(r.sv_sato2 || r.spo2, "%")}</td><td>${conU(r.sv_fio2 || r.fio2, "%")}</td><td>${conU(r.sv_peso || r.peso_kg, "Kg")}</td><td>${v(r.sv_glasgow || r.gcs)}</td></tr></tbody></table>
    <table class="grid-data-table"><thead><tr><th style="width:36%;">BALANCE HÍDRICO ACUMULADO PREVIO (24h)</th><th style="width:32%;">EGRESOS TOTALES</th><th style="width:32%;">BALANCE TOTAL RESULTANTE</th></tr></thead>
    <tbody><tr><td>${conU(r.bh_acumulado_prev, "mL")}</td><td>${conU(r.bh_egresos, "mL")}</td><td>${conU(r.bh_total, "mL")}</td></tr></tbody></table>
    <table class="table-section" style="margin-bottom:2px;font-size:8pt;">
      <tr><td style="width:18%;" class="th-sub">NEUROLÓGICO:</td><td class="val" colspan="3">${v(r.ef_neurologico)}</td></tr>
      <tr><td class="th-sub">OROFARINGE:</td><td class="val" style="width:32%;">${v(r.ef_orofaringe)}</td><td style="width:18%;" class="th-sub">CARDIOVASCULAR:</td><td class="val" style="width:32%;">${v(r.ef_cardiovascular)}</td></tr>
      <tr><td class="th-sub">RESPIRATORIO:</td><td class="val">${v(r.ef_respiratorio)}</td><td class="th-sub">ABDOMEN:</td><td class="val">${v(r.ef_abdomen)}</td></tr>
      <tr><td class="th-sub">G.U. / DIURESIS:</td><td class="val">${v(r.ef_gu_diuresis)}</td><td class="th-sub">PIEL / EXTREMIDADES:</td><td class="val">${v(r.ef_extremidades_piel)}</td></tr>
    </table>
  </div></div>
  <div class="soap-box"><div class="soap-header">(O) LABORATORIO &amp; GASES ARTERIALES (AGA) AL MOMENTO DE LA EVOLUCIÓN</div><div style="padding:3px 6px;">
    <table class="grid-data-table"><thead><tr><th>Hb (g/dL)</th><th>Hto (%)</th><th>Plaquetas (/uL)</th><th>Leucocitos (/uL)</th><th>PCR (mg/L)</th><th>Hgt (mg/dL)</th><th>Na (mEq/L)</th><th>K (mEq/L)</th><th>Cl (mEq/L)</th><th>Ca (mg/dL)</th></tr></thead>
    <tbody><tr><td>${v(r.lab_hb || r.hemoglobina)}</td><td>${v(r.lab_hto)}</td><td>${v(r.lab_plaquetas || r.plaquetas)}</td><td>${v(r.lab_leuc || r.leucocitos)}</td><td>${v(r.lab_pcr)}</td><td>${v(r.lab_hgt)}</td><td>${v(r.lab_na)}</td><td>${v(r.lab_k)}</td><td>${v(r.lab_cl)}</td><td>${v(r.lab_ca)}</td></tr></tbody></table>
    <table class="grid-data-table"><thead><tr><th>pH</th><th>pCO2 (mmHg)</th><th>HCO3 (mEq/L)</th><th>EB (mEq/L)</th><th>Lactato (mmol/L)</th><th>Índice PaFi</th><th>Urea (mg/dL)</th><th>Creatinina (mg/dL)</th></tr></thead>
    <tbody><tr><td>${v(r.aga_ph)}</td><td>${v(r.aga_pco2)}</td><td>${v(r.aga_hco3)}</td><td>${v(r.aga_eb)}</td><td>${v(r.aga_lactato)}</td><td>${v(r.lab_pafi)}</td><td>${v(r.lab_urea || r.urea)}</td><td>${v(r.lab_creatinina || r.creatinina)}</td></tr></tbody></table>
    <div style="font-size:7.5pt;color:#1e293b;margin-top:2px;"><strong>OTROS EXÁMENES TOXICOLÓGICOS:</strong> ${v(r.lab_otros)}</div>
  </div></div>
  <div class="soap-box"><div class="soap-header">(A) ANÁLISIS CLÍNICO-TOXICOLÓGICO &amp; DIAGNÓSTICOS DE EVOLUCIÓN</div><div class="soap-body" style="min-height:30px;">${v(r.analisis_a || r.analisis_toxicologico)}</div><div style="padding:0 6px 4px;"><table class="dx-table"><thead><tr><th style="width:65%;">DIAGNÓSTICO DE INGRESO / EVOLUCIÓN</th><th style="width:20%;text-align:center;">CÓDIGO CIE-10</th><th style="width:15%;text-align:center;">TIPO DX</th></tr></thead><tbody>${dxFilas.join("")}</tbody></table></div></div>
  <div class="soap-box"><div class="soap-header">(P) PLAN TERAPÉUTICO &amp; INDICACIONES MÉDICAS</div><div class="soap-body" style="min-height:36px;">${v(r.plan_p || r.plan_sugerencia_texto)}</div></div>
  <div class="nota-familiar"><strong>Nota informativa al familiar:</strong> ${v(r.nota_familiar, "Se informa detalladamente al familiar presente sobre el padecimiento actual, respuesta favorable al manejo médico, evolución hemodinámica y pronóstico de su familiar. Asimismo, se informa que la evolución no se encuentra exenta de complicaciones, absolviéndose dudas e interrogantes a entera satisfacción.")}</div>
  <div class="signatures-row">
    <div class="sign-col"><div class="sign-name">${v(r.familiar_responsable || r.nombre_paciente, "PACIENTE / FAMILIAR RESPONSABLE").toUpperCase()}</div><div class="sign-detail">Firma del Paciente o Familiar Responsable<br>DNI: ${v(r.dni_firmante || r.dni_paciente)}</div></div>
    <div class="sign-col"><div class="sign-name">${v(r.medico_evaluador || r.medico_unidad_evaluador, "MÉDICO EVALUADOR").toUpperCase()}</div><div class="sign-detail">Médico Evaluador${cmpRne ? `<br>${cmpRne}` : ""}</div></div>
  </div>
</div></body></html>`;
    },

    /**
     * Solicita al microservicio abrir directamente un archivo PDF físico existente sin sobrescribirlo
     */
    abrirPdfFisicoMicroservicio: async function (nombreArchivo, subcarpeta = "") {
      if (!nombreArchivo) return { ok: false, error: "Nombre de archivo ausente" };
      try {
        const res = await fetch(`${MICROSERVICE_URL}/openpdf`, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=UTF-8" },
          body: JSON.stringify({
            token: MICROSERVICE_TOKEN,
            filename: nombreArchivo,
            subcarpeta: subcarpeta
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.ok) {
          return { ok: false, error: data?.error || `HTTP ${res.status}` };
        }
        return { ok: true, ruta: data.path, nombre: data.filename || nombreArchivo };
      } catch (err) {
        return { ok: false, error: err.message || "Microservicio no disponible" };
      }
    },

    imprimirOExportarPdfCaso: async function (caso) {
      if (!caso) return { ok: false, error: "Caso no proporcionado" };

      const subcarpeta = caso.subcarpeta_pdf || this.obtenerSubcarpetaPdf(caso.modalidad);
      const esPdfImportado = caso.origen_importacion === "escaneo_carpetas_fisicas" || caso.origen_importacion === "importacion_directa_pdf";
      const nombreExistente = String(caso.nombre_archivo_pdf || caso.pdf_filename || "").trim();

      // Protección crítica: si el registro proviene de un PDF físico importado, abrir el archivo real intacto sin sobrescribirlo
      if (esPdfImportado && nombreExistente) {
        const stServicio = await this.verificarMicroservicio();
        if (stServicio.online) {
          const abierto = await this.abrirPdfFisicoMicroservicio(nombreExistente, subcarpeta);
          if (abierto.ok) {
            return {
              ok: true,
              metodo: "archivo_fisico_abierto",
              ruta: abierto.ruta,
              subcarpeta,
              nombre: abierto.nombre || nombreExistente
            };
          }
          return {
            ok: false,
            error: `No se encontró el archivo PDF original "${nombreExistente}" dentro de las subcarpetas del sistema. Verifique que el archivo esté ubicado en "${subcarpeta}".`
          };
        }
        return {
          ok: false,
          error: `Este registro corresponde a un PDF físico importado ("${nombreExistente}").\n\nPara abrir el PDF original intacto desde el sistema, ejecute Iniciar_Sistema_CIAT.bat (puerto 8765) o ábralo directamente desde su carpeta: ${subcarpeta}`
        };
      }

      const nombreArchivo = nombreExistente || this.generarNombreArchivoPdf(caso);
      const html = this.generarHtmlImpresionCaso(caso);

      // Intentar generación desatendida vía microservicio Edge Headless (sin abrir visor externo)
      const stServicio = await this.verificarMicroservicio();
      if (stServicio.online) {
        const res = await this.generarPdfMicroservicio(html, nombreArchivo, subcarpeta, false);
        if (res.ok) {
          // Imprimir directamente en la misma ventana de la aplicación (.bat / app)
          this.ejecutarImpresionIframeDirecto(html, nombreArchivo);
          return { ok: true, metodo: "microservicio", ruta: res.ruta, subcarpeta, nombre: nombreArchivo };
        }
      }

      // Fallback: Impresión directa en la misma ventana de la aplicación (.bat) sin abrir navegadores externos
      this.ejecutarImpresionIframeDirecto(html, nombreArchivo);
      return { ok: true, metodo: "impresion_directa", subcarpeta, nombre: nombreArchivo };
    },

    /**
     * Dispara el diálogo nativo de impresión directamente en la ventana activa mediante iframe oculto
     */
    ejecutarImpresionIframeDirecto: function (html, nombreArchivoSugerido = "") {
      const tituloLimpio = nombreArchivoSugerido ? String(nombreArchivoSugerido).replace(/\.pdf$/i, "").trim() : "";
      const htmlConTitulo = (tituloLimpio && /<title>[\s\S]*?<\/title>/i.test(html))
        ? html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(tituloLimpio)}</title>`)
        : html;
      const tituloOriginalDoc = document.title;
      if (tituloLimpio) document.title = tituloLimpio;
      let ifr = document.getElementById("hnchPrintHiddenIframe");
      if (!ifr) {
        ifr = document.createElement("iframe");
        ifr.id = "hnchPrintHiddenIframe";
        ifr.style.position = "fixed";
        ifr.style.right = "0";
        ifr.style.bottom = "0";
        ifr.style.width = "0";
        ifr.style.height = "0";
        ifr.style.border = "0";
        document.body.appendChild(ifr);
      }
      ifr.contentDocument.open();
      ifr.contentDocument.write(htmlConTitulo);
      ifr.contentDocument.close();
      setTimeout(() => {
        try {
          ifr.contentWindow.focus();
          ifr.contentWindow.print();
          if (tituloLimpio) setTimeout(() => { document.title = tituloOriginalDoc; }, 1200);
        } catch (e) {
          window.print();
        }
      }, 350);
    },

    /* ==========================================================================
       EXPORTACIÓN / IMPORTACIÓN (JSON Y CSV)
       ========================================================================== */

    /**
     * Descarga un archivo JSON con el respaldo completo
     */
    descargarRespaldoJson: function () {
      const casos = this.obtenerCasos();
      const backup = {
        tipo: "HNCH_TOX_RESPALDO_COMPLETO_V2",
        fecha_exportacion: new Date().toISOString(),
        version: APP_VERSION,
        conteo: casos.length,
        correlativos: sincronizarCorrelativosDesdeCasos(casos),
        correlativos_config: leerConfigCorrelativos(),
        medicos_evaluadores: this.obtenerMedicosEvaluadores(),
        records: casos
      };

      // Si el usuario activo es Administrador, incluir también usuarios, permisos y exclusiones para migración 100% completa
      if (esAdministradorActivo()) {
        try {
          const u1 = localStorage.getItem("HNCH_TOX_USERS");
          if (u1) backup.usuarios = JSON.parse(u1);
        } catch {}
        try {
          const u2 = localStorage.getItem("HNCH_TOX_AUTH_USERS_V33");
          if (u2) backup.usuarios_v33 = JSON.parse(u2);
        } catch {}
        try {
          const uEx = localStorage.getItem("HNCH_AUTH_USUARIOS_ELIMINADOS");
          if (uEx) backup.usuarios_eliminados = JSON.parse(uEx);
        } catch {}
      }

      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const d = new Date();
      const fecha = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
      a.href = url;
      a.download = `Respaldo_Toxicovigilancia_HNCH_${fecha}_${casos.length}casos.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },

    /**
     * Exporta los casos a una matriz CSV compatible con Excel (con codificación UTF-8 con BOM)
     * conteniendo todos los campos clínicos consolidados de los pacientes.
     */
    descargarMatrizCsv: function (nombreArchivo = null) {
      const casos = this.obtenerCasos();
      if (!casos.length) {
        alert("No hay casos registrados en la base para exportar.");
        return;
      }

      // Orden prioritario de campos clínicos para análisis epidemiológico
      const camposPrioritarios = [
        "case_id", "fecha_hora_registro", "modalidad", "nombre_paciente", "dni_paciente",
        "historia_clinica", "edad_anios", "sexo", "procedencia_paciente", "familiar_a_cargo",
        "parentesco_familiar_cargo", "celular_familiar_cargo", "medico_solicitante",
        "agente_principal", "grupo_toxico", "via", "intencionalidad", "tiempo_exposicion_h",
        "pas", "pad", "fc", "fr", "spo2", "temperatura", "gcs",
        "pss", "pss_descripcion_calculada", "pop_score", "pop_severidad",
        "sad_persons_score", "sad_persons_nivel", "sad_persons_factores_presentes",
        "imc_ce", "talla_m_ce", "peso_kg_ce",
        "diagnostico_1", "cie10_1", "certeza_dx_1",
        "diagnostico_2", "cie10_2", "certeza_dx_2",
        "diagnostico_3", "cie10_3", "certeza_dx_3",
        "analisis_toxicologico", "recomendacion_principal", "recomendacion_secundaria",
        "destino_final", "revaloracion_indicada", "medico_unidad_evaluador"
      ];

      // Consolidar todos los campos existentes en los registros
      const cabecerasSet = new Set(camposPrioritarios);
      casos.forEach(c => Object.keys(c).forEach(k => cabecerasSet.add(k)));
      const cabeceras = Array.from(cabecerasSet);

      const delimitador = ";"; // Separador estándar en Excel para Perú / Latinoamérica
      const lineas = [];

      // Fila 1: Cabeceras
      lineas.push(cabeceras.map(c => `"${String(c).replace(/"/g, '""')}"`).join(delimitador));

      // Filas de datos
      casos.forEach(c => {
        const fila = cabeceras.map(k => {
          let val = c[k];
          if (val === undefined || val === null) val = "";
          else if (typeof val === "object") val = JSON.stringify(val);
          else val = String(val);

          // Sanitizar saltos de línea para mantener 1 registro por línea en Excel
          val = val.replace(/\r?\n/g, " ").replace(/"/g, '""');
          return `"${val}"`;
        });
        lineas.push(fila.join(delimitador));
      });

      // Codificación UTF-8 con BOM (\uFEFF) para visualización inmediata en Microsoft Excel
      const csvContent = "\uFEFF" + lineas.join("\r\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const d = new Date();
      const fecha = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
      a.href = url;
      a.download = nombreArchivo || `Matriz_Toxicovigilancia_HNCH_${fecha}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },

    /**
     * Importa registros desde un texto JSON
     */
    importarJson: function (jsonTexto) {
      try {
        const parsed = JSON.parse(jsonTexto);
        let usuariosRestaurados = 0;
        let medicosRestaurados = 0;
        let numeracionRestaurada = false;

        // Soporte nativo para paquetes de Migración Total (HNCH_MIGRACION_TOTAL)
        if (parsed && parsed.tipo === "HNCH_MIGRACION_TOTAL" && parsed.keys && typeof parsed.keys === "object") {
          const keysObj = parsed.keys;
          let entrantesMig = [];
          if (keysObj[STORAGE_KEY]) {
            try {
              const rawCases = JSON.parse(keysObj[STORAGE_KEY]);
              if (Array.isArray(rawCases)) entrantesMig = rawCases;
              else if (Array.isArray(rawCases?.records)) entrantesMig = rawCases.records;
            } catch {}
          }
          if (keysObj[MEDICOS_KEY]) {
            try {
              const medArr = JSON.parse(keysObj[MEDICOS_KEY]);
              if (Array.isArray(medArr) && medArr.length > 0) {
                localStorage.setItem(MEDICOS_KEY, JSON.stringify(medArr));
                medicosRestaurados = medArr.length;
              }
            } catch {}
          }
          if (esAdministradorActivo()) {
            ["HNCH_TOX_USERS", "HNCH_TOX_AUTH_USERS_V33", "HNCH_AUTH_USUARIOS_ELIMINADOS"].forEach(uk => {
              if (keysObj[uk]) {
                try {
                  const arr = JSON.parse(keysObj[uk]);
                  if (Array.isArray(arr)) {
                    localStorage.setItem(uk, JSON.stringify(arr));
                    if (uk === "HNCH_TOX_USERS") usuariosRestaurados = arr.length;
                  }
                } catch {}
              }
            });
            if (keysObj[CORRELATIVOS_CONFIG_KEY]) {
              try {
                const cCfg = JSON.parse(keysObj[CORRELATIVOS_CONFIG_KEY]);
                if (cCfg && typeof cCfg === "object") {
                  guardarConfigCorrelativos({ ...leerConfigCorrelativos(), ...cCfg });
                  numeracionRestaurada = true;
                }
              } catch {}
            }
          }
          let corrMig = null;
          if (keysObj[CORRELATIVOS_KEY]) {
            try { corrMig = JSON.parse(keysObj[CORRELATIVOS_KEY]); } catch {}
          }
          const actualesMig = this.obtenerCasos();
          const fusionadosMig = fusionarColecciones(actualesMig, entrantesMig);
          if (corrMig && esAdministradorActivo()) {
            guardarCorrelativos(corrMig);
            numeracionRestaurada = true;
          } else {
            sincronizarCorrelativosDesdeCasos(fusionadosMig, corrMig);
          }
          this.guardarCasos(fusionadosMig, { motivo: "migracion_total_json" });
          return {
            ok: true,
            importados: entrantesMig.length,
            total: fusionadosMig.length,
            usuariosRestaurados,
            medicosRestaurados,
            numeracionRestaurada
          };
        }

        let entrantes = [];
        if (Array.isArray(parsed)) entrantes = parsed;
        else if (Array.isArray(parsed?.records)) entrantes = parsed.records;
        else if (Array.isArray(parsed?.registros)) entrantes = parsed.registros;
        else if (parsed?.record) entrantes = [parsed.record];
        else throw new Error("Estructura JSON no reconocida");

        // Remover los IDs entrantes de la lista de exclusión definitiva para permitir su restauración efectiva
        const eliminadosActuales = obtenerCasosEliminados();
        if (eliminadosActuales.length > 0) {
          const idsEntrantes = new Set(entrantes.map(c => String(c.case_id || c.id || "").trim()).filter(Boolean));
          const nuevosEliminados = eliminadosActuales.filter(id => !idsEntrantes.has(id));
          localStorage.setItem(DELETED_CASES_KEY, JSON.stringify(nuevosEliminados));
        }

        // Restaurar médicos evaluadores si vienen incluidos en el respaldo
        if (Array.isArray(parsed?.medicos_evaluadores) && parsed.medicos_evaluadores.length > 0) {
          try {
            const actualesMed = this.obtenerMedicosEvaluadores();
            const mapMed = new Map();
            actualesMed.forEach(m => { if (m && (m.id || m.nombreCompleto)) mapMed.set(m.id || m.nombreCompleto, m); });
            parsed.medicos_evaluadores.forEach(m => { if (m && (m.id || m.nombreCompleto)) mapMed.set(m.id || m.nombreCompleto, m); });
            const medFusionados = Array.from(mapMed.values());
            this.guardarMedicosEvaluadores(medFusionados);
            medicosRestaurados = parsed.medicos_evaluadores.length;
          } catch {}
        }

        // Si el usuario activo es Administrador, restaurar también usuarios y configuración de numeración incluidos
        if (esAdministradorActivo()) {
          if (Array.isArray(parsed?.usuarios) && parsed.usuarios.length > 0) {
            try {
              const rawU = localStorage.getItem("HNCH_TOX_USERS");
              const actualesU = rawU ? JSON.parse(rawU) : [];
              const mapU = new Map();
              if (Array.isArray(actualesU)) actualesU.forEach(u => { if (u && u.username) mapU.set(String(u.username).toLowerCase(), u); });
              parsed.usuarios.forEach(u => { if (u && u.username) mapU.set(String(u.username).toLowerCase(), u); });
              const uFinal = Array.from(mapU.values());
              localStorage.setItem("HNCH_TOX_USERS", JSON.stringify(uFinal));
              usuariosRestaurados = parsed.usuarios.length;
            } catch {}
          }
          if (Array.isArray(parsed?.usuarios_v33) && parsed.usuarios_v33.length > 0) {
            try {
              const rawU2 = localStorage.getItem("HNCH_TOX_AUTH_USERS_V33");
              const actualesU2 = rawU2 ? JSON.parse(rawU2) : [];
              const mapU2 = new Map();
              if (Array.isArray(actualesU2)) actualesU2.forEach(u => { if (u && u.username) mapU2.set(String(u.username).toLowerCase(), u); });
              parsed.usuarios_v33.forEach(u => { if (u && u.username) mapU2.set(String(u.username).toLowerCase(), u); });
              localStorage.setItem("HNCH_TOX_AUTH_USERS_V33", JSON.stringify(Array.from(mapU2.values())));
            } catch {}
          }
          if (Array.isArray(parsed?.usuarios_eliminados)) {
            try { localStorage.setItem("HNCH_AUTH_USUARIOS_ELIMINADOS", JSON.stringify(parsed.usuarios_eliminados)); } catch {}
          }
          if (parsed?.correlativos_config && typeof parsed.correlativos_config === "object") {
            guardarConfigCorrelativos({ ...leerConfigCorrelativos(), ...parsed.correlativos_config });
            numeracionRestaurada = true;
          }
        }

        const actuales = this.obtenerCasos();
        const fusionados = fusionarColecciones(actuales, entrantes);
        if (parsed?.correlativos && esAdministradorActivo() && parsed?.correlativos_config?.override_manual) {
          guardarCorrelativos({ ...leerCorrelativos(), ...parsed.correlativos });
          numeracionRestaurada = true;
        } else {
          sincronizarCorrelativosDesdeCasos(fusionados, parsed?.correlativos || null);
        }
        this.guardarCasos(fusionados, { motivo: "restauracion_respaldo_json" });

        return {
          ok: true,
          importados: entrantes.length,
          total: fusionados.length,
          usuariosRestaurados,
          medicosRestaurados,
          numeracionRestaurada
        };
      } catch (err) {
        return { ok: false, error: err.message || "JSON inválido" };
      }
    },

    /**
     * Parsea metadatos clínicos inferidos del nombre de un archivo PDF oficial
     * Formatos soportados:
     * - 20261006_INFORME_CE_41829035_ALARCON.pdf
     * - 20260930_005839_INFORME_IC_GUTIERREZ.pdf
     * - INFORME_TIC_70891243_QUISPE.pdf
     * - INFORME_TOX_45892104_HNCH-CE-20261006-1001.pdf
     */
    parsearMetadataPdfFisico: function (archivoObj) {
      const filename = typeof archivoObj === "string" ? archivoObj : (archivoObj.filename || archivoObj.name || "");
      const modalidadSugerida = typeof archivoObj === "object" ? (archivoObj.modalidad || "") : "";
      const base = filename.replace(/\.pdf$/i, "").trim();

      // 1. Extraer o inferir modalidad (Priorizar la carpeta física detectada por /scanpdfs cuando está disponible)
      let modalidad = "INTERCONSULTA";
      const modSugUpper = String(modalidadSugerida || "").toUpperCase().trim();
      const baseUpper = base.toUpperCase();
      if (modSugUpper.includes("CONSULTORIO")) {
        modalidad = "CONSULTORIO_EXTERNO";
      } else if (modSugUpper.includes("TELE")) {
        modalidad = "TELEINTERCONSULTA";
      } else if (modSugUpper.includes("EVOLUCION") || modSugUpper.includes("EVOLUCIÓN") || modSugUpper.includes("EVO")) {
        modalidad = "NOTA_EVOLUCION";
      } else if (modSugUpper.includes("INTERCONSULTA")) {
        modalidad = "INTERCONSULTA";
      } else if (
        baseUpper.startsWith("CE_INFORME") ||
        baseUpper.startsWith("CE_") ||
        baseUpper.includes("_CE_") ||
        baseUpper.includes("CONSULTORIO")
      ) {
        modalidad = "CONSULTORIO_EXTERNO";
      } else if (
        baseUpper.startsWith("TIC_INFORME") ||
        baseUpper.startsWith("TIC_") ||
        baseUpper.includes("_TIC_") ||
        baseUpper.includes("TELE")
      ) {
        modalidad = "TELEINTERCONSULTA";
      } else if (
        baseUpper.startsWith("EVO_INFORME") ||
        baseUpper.startsWith("EVO_") ||
        baseUpper.includes("_EVO_") ||
        baseUpper.includes("EVOLUCION") ||
        baseUpper.includes("EVOLUCIÓN")
      ) {
        modalidad = "NOTA_EVOLUCION";
      } else if (
        baseUpper.startsWith("IC_INFORME") ||
        baseUpper.startsWith("IC_") ||
        baseUpper.includes("_IC_") ||
        baseUpper.includes("INTERCONSULTA")
      ) {
        modalidad = "INTERCONSULTA";
      }

      // Prefijo del código de caso
      let prefijo = "HNCH-IC";
      if (modalidad === "CONSULTORIO_EXTERNO") prefijo = "HNCH-CE";
      else if (modalidad === "TELEINTERCONSULTA") prefijo = "HNCH-TIC";
      else if (modalidad === "NOTA_EVOLUCION") prefijo = "HNCH-EVO";

      // 2. Extraer case_id si ya existe en el nombre (ej. HNCH-CE-20261006-1001)
      let caseId = "";
      const matchId = base.match(/(HNCH-[A-Za-z0-9-]+|TOX-[A-Za-z0-9-]+)/i);
      if (matchId) {
        caseId = matchId[1].toUpperCase();
      }

      // 3. Extraer fecha (al inicio, al final o en cualquier parte: YYYYMMDD o YYYYMMDD_HHMMSS)
      let fechaIso = (typeof archivoObj === "object" && archivoObj.modified) ? archivoObj.modified : new Date().toISOString();
      let fechaYmd = "";
      let fechaEncontrada = "";

      // Formato A: Al inicio (^20261006_...)
      const matchFechaInicio = base.match(/^((?:19|20)\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?:_(\d{2})(\d{2})(\d{2}))?/);
      // Formato B: Al final (..._20261009$)
      const matchFechaFin = base.match(/(?:_|-|\s)((?:19|20)\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?:_(\d{2})(\d{2})(\d{2}))?$/);
      // Formato C: En cualquier parte con separadores
      const matchFechaCualquiera = base.match(/(?:^|_|-|\s)((?:19|20)\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?:_(\d{2})(\d{2})(\d{2}))?(?=_|-|\s|\.|$)/);

      const matchFecha = matchFechaInicio || matchFechaFin || matchFechaCualquiera;
      if (matchFecha) {
        const [_, y, m, d, hh, mm, ss] = matchFecha;
        fechaYmd = `${y}${m}${d}`;
        fechaEncontrada = fechaYmd;
        try {
          const dateObj = new Date(
            parseInt(y, 10),
            parseInt(m, 10) - 1,
            parseInt(d, 10),
            hh ? parseInt(hh, 10) : 10,
            mm ? parseInt(mm, 10) : 0,
            ss ? parseInt(ss, 10) : 0
          );
          if (!isNaN(dateObj.getTime())) {
            fechaIso = dateObj.toISOString();
          }
        } catch (_) {}
      } else {
        let dBase = new Date();
        if (typeof archivoObj === "object" && archivoObj.modified) {
          const dMod = new Date(archivoObj.modified);
          if (!isNaN(dMod.getTime())) dBase = dMod;
        }
        fechaYmd = `${dBase.getFullYear()}${String(dBase.getMonth() + 1).padStart(2, "0")}${String(dBase.getDate()).padStart(2, "0")}`;
        fechaIso = dBase.toISOString();
      }

      // Extraer correlativo heredado si el PDF sigue formato antiguo (ej. INTERCONSULTA_0313_..., EVOLUCIÓN_0170_...)
      let correlativoDetectado = null;
      const matchCorr = base.match(/(?:INTERCONSULTA|EVOLUCI[OÓ]N|TELEINTERCONSULTA|CONSULTORIO)[_\-\s]+(\d{3,5})(?=[_\-\s]|$)/i);
      if (matchCorr) {
        const nCorr = parseInt(matchCorr[1], 10);
        if (Number.isFinite(nCorr) && nCorr > 0) {
          correlativoDetectado = nCorr;
          sincronizarCorrelativosDesdeCasos([{ modalidad, numero_correlativo: nCorr }]);
        }
      }

      // 4. Extraer DNI / Documento (8 o más dígitos ubicados en cualquier parte)
      let dni = "";
      const regexNumeros = /(?:^|_|-|\s)([0-9]{8,15})(?=_|-|\.|\s|$)/g;
      let matchNum;
      while ((matchNum = regexNumeros.exec(base)) !== null) {
        const candidate = matchNum[1];
        // Omitir si coincide exactamente con la fecha extraída
        if (fechaEncontrada && candidate === fechaEncontrada) {
          continue;
        }
        dni = candidate;
        break;
      }
      if (!dni) {
        const regex7 = /(?:^|_|-|\s)([0-9]{7})(?=_|-|\.|\s|$)/g;
        let match7;
        while ((match7 = regex7.exec(base)) !== null) {
          if (fechaEncontrada && match7[1] === fechaEncontrada) continue;
          dni = match7[1];
          break;
        }
      }

      // 5. Extraer Apellidos / Identificador del paciente (incluso en minúsculas)
      let apellidos = "";
      const tokensIgnorar = new Set([
        "CE", "IC", "TIC", "INFORME", "INF", "CONSULTA", "CONSULTORIO", "EXTERNO", "EXTERNA",
        "INTERCONSULTA", "TELE", "TELEINTERCONSULTA", "AMBULATORIA", "AMBULATORIO",
        "1RA", "2DA", "3RA", "4TA", "5TA", "PRIMERA", "SEGUNDA", "TERCERA",
        "CONTROL", "REEVALUACION", "REVALORACION", "EVOLUCION", "SEGUIMIENTO",
        "TEST", "SIMULACION", "FINAL", "CERTIFICADO", "HNCH", "CIAT", "TOX",
        "PACIENTE", "PDF", "DOC", "NUEVO", "NUEVA", "ALTA", "MEDICO", "EVALUACION"
      ]);

      const tokens = base.replace(/,/g, " ").split(/[_\-\s]+/).map(t => t.trim()).filter(Boolean);
      const candidatosTexto = [];

      for (const tok of tokens) {
        const tokUpper = tok.toUpperCase();
        if (/^\d+$/.test(tok)) continue;
        if (tokUpper.startsWith("HNCH") || tokUpper.startsWith("TOX")) continue;
        if (tokensIgnorar.has(tokUpper)) continue;
        if (tok.length < 2) continue;
        candidatosTexto.push(tokUpper);
      }

      if (candidatosTexto.length > 0) {
        apellidos = candidatosTexto.join(" ");
      }

      const nombrePaciente = apellidos
        ? `${apellidos}, PACIENTE (IMPORTADO PDF)`
        : (dni ? `PACIENTE DNI ${dni} (IMPORTADO PDF)` : `PACIENTE NO IDENTIFICADO (${base})`);

      if (!caseId) {
        const sufijo = dni ? dni.slice(-4) : Math.floor(1000 + Math.random() * 9000);
        caseId = `${prefijo}-${fechaYmd}-${sufijo}`;
      }

      return {
        case_id: caseId,
        id: caseId,
        modalidad: modalidad,
        numero_correlativo: correlativoDetectado,
        fecha_hora_registro: fechaIso,
        fecha_hora_generacion_pdf: (typeof archivoObj === "object" && archivoObj.modified) ? archivoObj.modified : fechaIso,
        nombre_archivo_pdf: filename,
        pdf_filename: filename,
        ruta_pdf_fisico: (typeof archivoObj === "object" && archivoObj.path) ? archivoObj.path : "",
        subcarpeta_pdf: (typeof archivoObj === "object" && archivoObj.subcarpeta) ? archivoObj.subcarpeta : this.obtenerSubcarpetaPdf(modalidad),
        dni_paciente: dni || "00000000",
        dni: dni || "00000000",
        numero_documento: dni || "00000000",
        nombre_paciente: nombrePaciente,
        historia_clinica: dni ? `HC-${dni}` : `HC-${caseId}`,
        edad_anios: 35,
        sexo: "No especificado",
        agente_principal: "Atención Toxicológica (Archivo físico importado)",
        grupo_toxico: "Varios",
        via: "No especificada",
        intencionalidad: "No especificada",
        diagnostico_1: "Efecto tóxico de sustancia no especificada",
        cie10_1: "T65.9",
        certeza_dx_1: "Presuntivo",
        medico_unidad_evaluador: "CIAT HNCH",
        medico_evaluador: "CIAT HNCH",
        usuario_registro: "admin",
        nombre_usuario_registro: "Sincronizador Físico",
        destino_final: "Archivo físico documental",
        pss_puntaje_calculado: 1,
        pss: 1,
        origen_importacion: (typeof archivoObj === "object" && archivoObj.origen) ? archivoObj.origen : "escaneo_carpetas_fisicas"
      };
    },

    /**
     * Importa uno o múltiples archivos PDF seleccionados directamente por el usuario
     * desde cualquier carpeta local, sin requerir microservicio activo.
     * @param {Array<File|Object>} archivos Lista de objetos File o { name/filename, lastModified }
     * @returns {Object} { ok: boolean, importados: number, total: number, nuevos: Array }
     */
    importarArchivosPdfDirecto: function (archivos) {
      if (!Array.isArray(archivos) || archivos.length === 0) {
        return { ok: false, error: "No se seleccionaron archivos para importar." };
      }

      try {
        const casosActuales = this.obtenerCasos();

        // Sets de búsqueda rápida para evitar duplicidad exacta de archivo
        const nombresArchivosExistentes = new Set(
          casosActuales.map(c => String(c.nombre_archivo_pdf || c.pdf_filename || "").trim().toLowerCase()).filter(Boolean)
        );
        const caseIdsExistentes = new Set(
          casosActuales.map(c => String(c.case_id || c.id || "").trim().toUpperCase()).filter(Boolean)
        );

        const nuevosCasos = [];
        const eliminadosActuales = obtenerCasosEliminados();
        const setEliminados = new Set(eliminadosActuales);
        const idsARestaurar = [];

        for (const file of archivos) {
          const fName = String(file.name || file.filename || "").trim();
          if (!fName || !fName.toLowerCase().endsWith(".pdf")) continue;

          const fNameLower = fName.toLowerCase();

          // Si el archivo exacto ya está registrado, omitir duplicado
          if (nombresArchivosExistentes.has(fNameLower)) {
            continue;
          }

          const fileObj = {
            filename: fName,
            name: fName,
            modified: file.lastModified ? new Date(file.lastModified).toISOString() : new Date().toISOString(),
            origen: "importacion_directa_pdf"
          };

          const nuevoCaso = this.parsearMetadataPdfFisico(fileObj);

          // Si el case_id colisiona con uno existente, generar un sufijo aleatorio
          if (caseIdsExistentes.has(nuevoCaso.case_id.toUpperCase())) {
            const rand = Math.floor(1000 + Math.random() * 9000);
            nuevoCaso.case_id = `${nuevoCaso.case_id}-${rand}`;
            nuevoCaso.id = nuevoCaso.case_id;
          }

          if (setEliminados.has(nuevoCaso.case_id)) {
            idsARestaurar.push(nuevoCaso.case_id);
          }

          nuevosCasos.push(nuevoCaso);
          nombresArchivosExistentes.add(fNameLower);
          caseIdsExistentes.add(nuevoCaso.case_id.toUpperCase());
        }

        if (nuevosCasos.length > 0) {
          if (idsARestaurar.length > 0) {
            const setRestaurar = new Set(idsARestaurar);
            const filtradosEliminados = eliminadosActuales.filter(id => !setRestaurar.has(id));
            localStorage.setItem(DELETED_CASES_KEY, JSON.stringify(filtradosEliminados));
          }

          const fusionados = [...nuevosCasos, ...casosActuales];
          this.guardarCasos(fusionados, { motivo: "importacion_directa_pdf" });
        }

        return {
          ok: true,
          escaneados: archivos.length,
          omitidos: Math.max(0, archivos.length - nuevosCasos.length),
          importados: nuevosCasos.length,
          total: casosActuales.length + nuevosCasos.length,
          nuevos: nuevosCasos
        };
      } catch (err) {
        console.error("Error al importar archivos PDF directo:", err);
        return {
          ok: false,
          error: err.message || "Error al procesar los archivos PDF seleccionados."
        };
      }
    },

    /**
     * Escanea las carpetas físicas de PDFs en el servidor local e importa reportes sueltos
     * que no figuren en la base de datos operativa.
     */
    escanearEImportarPdfsFisicos: async function () {
      try {
        const res = await fetch(`${MICROSERVICE_URL}/scanpdfs`, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=UTF-8" },
          body: JSON.stringify({ token: MICROSERVICE_TOKEN })
        });
        if (!res.ok) {
          throw new Error(`Error del microservicio (${res.status})`);
        }
        const data = await res.json();
        const archivosBrutos = Array.isArray(data?.files) ? data.files : (data?.files ? [data.files] : null);
        if (!data || !data.ok || !Array.isArray(archivosBrutos)) {
          throw new Error(data?.error || "Respuesta inválida del servidor");
        }

        const archivosFisicos = archivosBrutos;
        const casosActuales = this.obtenerCasos();

        // Sets para búsqueda rápida de casos ya registrados
        const nombresArchivosExistentes = new Set(
          casosActuales.map(c => String(c.nombre_archivo_pdf || c.pdf_filename || "").trim().toLowerCase()).filter(Boolean)
        );
        const caseIdsExistentes = new Set(
          casosActuales.map(c => String(c.case_id || c.id || "").trim().toUpperCase()).filter(Boolean)
        );

        const nuevosCasos = [];
        const eliminadosActuales = obtenerCasosEliminados();
        const setEliminados = new Set(eliminadosActuales);
        const idsARestaurar = [];
        let vinculadosExistentes = 0;

        const clasificarMod = m => {
          const s = String(m || "").toLowerCase();
          if (s.includes("tele")) return "teleinterconsulta";
          if (s.includes("evolucion") || s.includes("evolución") || s.includes("evo")) return "nota_evolucion";
          if (s.includes("consultorio") || s.includes("ambulatorio")) return "consultorio";
          return "interconsulta";
        };

        for (const fileObj of archivosFisicos) {
          const fName = String(fileObj.filename || "").trim();
          const fNameLower = fName.toLowerCase();
          if (!fNameLower.endsWith(".pdf")) continue;

          // 1. Verificar si ya está registrado por nombre exacto de archivo
          if (nombresArchivosExistentes.has(fNameLower)) {
            continue;
          }

          // 2. Parsear metadatos del PDF físico
          const nuevoCaso = this.parsearMetadataPdfFisico(fileObj);
          // Sanitizar case_id para evitar comillas o caracteres conflictivos
          nuevoCaso.case_id = String(nuevoCaso.case_id || "").replace(/[^A-Za-z0-9_-]/g, "") || generarIdCaso(prefijoPorModalidad(nuevoCaso.modalidad));
          nuevoCaso.id = nuevoCaso.case_id;

          // 3. Si existe un registro clínico completo (no importado) sin archivo PDF asignado para mismo DNI + modalidad + fecha, vincularle este PDF en lugar de duplicar
          const dniLimpio = nuevoCaso.dni_paciente;
          if (dniLimpio && dniLimpio.length >= 7 && dniLimpio !== "00000000") {
            const fechaNuevo = (nuevoCaso.fecha_hora_registro || "").slice(0, 10);
            const existenteSinPdf = casosActuales.find(c => {
              const yaTienePdf = Boolean(String(c.nombre_archivo_pdf || c.pdf_filename || "").trim());
              if (yaTienePdf) return false;
              const esImportado = c.origen_importacion === "escaneo_carpetas_fisicas" || c.origen_importacion === "importacion_directa_pdf";
              if (esImportado) return false;
              const cDni = String(c.dni_paciente || c.dni || c.numero_documento || "").trim();
              const cMod = clasificarMod(c.modalidad);
              const nMod = clasificarMod(nuevoCaso.modalidad);
              const cFecha = (c.fecha_hora_registro || "").slice(0, 10);
              return cDni === dniLimpio && cMod === nMod && (cFecha && fechaNuevo && cFecha === fechaNuevo);
            });
            if (existenteSinPdf) {
              existenteSinPdf.nombre_archivo_pdf = fName;
              existenteSinPdf.pdf_filename = fName;
              existenteSinPdf.subcarpeta_pdf = nuevoCaso.subcarpeta_pdf;
              existenteSinPdf.ruta_pdf_fisico = nuevoCaso.ruta_pdf_fisico;
              nombresArchivosExistentes.add(fNameLower);
              vinculadosExistentes++;
              continue;
            }
          }

          // 4. Garantizar case_id único sin descartar nunca un PDF distinto (ej. 2 atenciones del mismo paciente el mismo día)
          if (caseIdsExistentes.has(nuevoCaso.case_id.toUpperCase())) {
            const baseId = nuevoCaso.case_id;
            let suf = 2;
            while (caseIdsExistentes.has(`${baseId}-${suf}`.toUpperCase())) {
              suf++;
            }
            nuevoCaso.case_id = `${baseId}-${suf}`;
            nuevoCaso.id = nuevoCaso.case_id;
          }

          // Si este case_id estaba en la lista de eliminados, habilitarlo para ser restaurado/importado
          if (setEliminados.has(nuevoCaso.case_id)) {
            idsARestaurar.push(nuevoCaso.case_id);
          }

          nuevosCasos.push(nuevoCaso);
          nombresArchivosExistentes.add(fNameLower);
          caseIdsExistentes.add(nuevoCaso.case_id.toUpperCase());
        }

        if (nuevosCasos.length > 0 || vinculadosExistentes > 0) {
          if (idsARestaurar.length > 0) {
            const setRestaurar = new Set(idsARestaurar);
            const filtradosEliminados = eliminadosActuales.filter(id => !setRestaurar.has(id));
            localStorage.setItem(DELETED_CASES_KEY, JSON.stringify(filtradosEliminados));
          }

          const fusionados = [...nuevosCasos, ...casosActuales];
          this.guardarCasos(fusionados, { motivo: "importacion_reportes_fisicos" });
        }

        return {
          ok: true,
          escaneados: archivosFisicos.length,
          omitidos: Math.max(0, archivosFisicos.length - nuevosCasos.length - vinculadosExistentes),
          vinculados: vinculadosExistentes,
          importados: nuevosCasos.length,
          total: casosActuales.length + nuevosCasos.length,
          nuevos: nuevosCasos
        };
      } catch (err) {
        console.error("Error al escanear e importar PDFs:", err);
        return {
          ok: false,
          error: err.message || "Error al comunicarse con el microservicio local"
        };
      }
    },

    /* ==========================================================================
       GESTIÓN DE MÉDICOS EVALUADORES CIAT
       ========================================================================== */

    /**
     * Obtiene la lista de médicos evaluadores registrados
     */
    obtenerMedicosEvaluadores: function () {
      try {
        const raw = localStorage.getItem(MEDICOS_KEY);
        if (!raw) {
          localStorage.setItem(MEDICOS_KEY, JSON.stringify(MEDICOS_PREDETERMINADOS));
          return [...MEDICOS_PREDETERMINADOS];
        }
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) && parsed.length > 0 ? parsed : [...MEDICOS_PREDETERMINADOS];
      } catch (e) {
        console.error("Error al leer médicos evaluadores:", e);
        return [...MEDICOS_PREDETERMINADOS];
      }
    },

    /**
     * Guarda la lista de médicos evaluadores en localStorage
     */
    guardarMedicosEvaluadores: function (lista) {
      if (!Array.isArray(lista)) return false;
      try {
        localStorage.setItem(MEDICOS_KEY, JSON.stringify(lista));
        return true;
      } catch (e) {
        console.error("Error al guardar médicos evaluadores:", e);
        return false;
      }
    },

    /**
     * Registra un nuevo médico evaluador
     * Obligatorios: nombres, apellidos, genero
     * Opcionales: cmp, rne
     */
    agregarMedicoEvaluador: function (data) {
      if (!data || !data.nombres || !data.apellidos || !data.genero) {
        return { ok: false, error: "Nombres, apellidos y género son obligatorios." };
      }
      const lista = this.obtenerMedicosEvaluadores();
      const esFemenino = String(data.genero).toLowerCase().startsWith("f");
      const prefijo = esFemenino ? "Dra." : "Dr.";
      const nombres = String(data.nombres).trim();
      const apellidos = String(data.apellidos).trim();
      const nombreCompleto = `${prefijo} ${nombres} ${apellidos}`;
      const cmp = String(data.cmp || "").trim();
      const rne = String(data.rne || "").trim();

      const nuevo = {
        id: "MED-" + Date.now(),
        genero: esFemenino ? "Femenino" : "Masculino",
        prefijo,
        nombres,
        apellidos,
        nombreCompleto,
        cmp,
        rne,
        cargo: "Médico Evaluador CIAT",
        fechaRegistro: new Date().toISOString()
      };

      lista.push(nuevo);
      const ok = this.guardarMedicosEvaluadores(lista);
      return { ok, medico: nuevo };
    },

    /**
     * Actualiza los datos de un médico evaluador existente
     */
    actualizarMedicoEvaluador: function (id, data) {
      if (!id || !data || !data.nombres || !data.apellidos || !data.genero) {
        return { ok: false, error: "ID, nombres, apellidos y género son obligatorios." };
      }
      const lista = this.obtenerMedicosEvaluadores();
      const idx = lista.findIndex(m => m.id === id);
      if (idx === -1) {
        return { ok: false, error: "Médico evaluador no encontrado." };
      }

      const esFemenino = String(data.genero).toLowerCase().startsWith("f");
      const prefijo = esFemenino ? "Dra." : "Dr.";
      const nombres = String(data.nombres).trim();
      const apellidos = String(data.apellidos).trim();
      const nombreCompleto = `${prefijo} ${nombres} ${apellidos}`;
      const cmp = String(data.cmp || "").trim();
      const rne = String(data.rne || "").trim();

      lista[idx] = {
        ...lista[idx],
        genero: esFemenino ? "Femenino" : "Masculino",
        prefijo,
        nombres,
        apellidos,
        nombreCompleto,
        cmp,
        rne,
        fechaModificacion: new Date().toISOString()
      };

      const ok = this.guardarMedicosEvaluadores(lista);
      return { ok, medico: lista[idx] };
    },

    /**
     * Elimina un médico evaluador por su ID
     */
    eliminarMedicoEvaluador: function (id) {
      if (!id) return false;
      const lista = this.obtenerMedicosEvaluadores();
      const filtrada = lista.filter(m => m.id !== id);
      return this.guardarMedicosEvaluadores(filtrada);
    },

    /**
     * Rellena un elemento <select> con los médicos evaluadores activos del catálogo.
     * @param {HTMLSelectElement|string} selectElementOrId - Elemento select o su ID en el DOM.
     * @param {string} [valorSeleccionado] - Valor a preseleccionar (nombreCompleto).
     */
    poblarSelectorMedicos: function (selectElementOrId, valorSeleccionado) {
      const select = typeof selectElementOrId === "string"
        ? document.getElementById(selectElementOrId)
        : selectElementOrId;
      if (!select) return;

      const medicos = this.obtenerMedicosEvaluadores().filter(function (m) {
        return m.activo !== false;
      });

      const valPrevio = valorSeleccionado || select.value;
      select.innerHTML = "";

      medicos.forEach(function (m) {
        const opt = document.createElement("option");
        const cmpRne = [
          m.cmp ? ("CMP: " + m.cmp) : "",
          m.rne ? ("RNE: " + m.rne) : ""
        ].filter(Boolean).join(" \u2014 ");
        const textoVisible = cmpRne
          ? (m.nombreCompleto + " (" + cmpRne + ")")
          : m.nombreCompleto;
        opt.value = m.nombreCompleto;
        opt.textContent = textoVisible;
        if (valPrevio && (
          valPrevio === m.nombreCompleto ||
          valPrevio.includes(m.nombreCompleto) ||
          m.nombreCompleto.includes(valPrevio)
        )) {
          opt.selected = true;
        }
        select.appendChild(opt);
      });
    },

    fusionarColecciones: fusionarColecciones,
    generarIdCaso: generarIdCaso,

    /**
     * Obtiene los casos archivados en la papelera histórica de seguridad
     */
    obtenerCasosPapelera: function () {
      try {
        const raw = localStorage.getItem("HNCH_TOX_PAPELERA_HISTORICO");
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    },

    /**
     * Restaura un caso previamente eliminado de la papelera histórica
     */
    restaurarCaso: function (caseId) {
      if (!caseId) return false;
      const idStr = String(caseId).trim();
      const papelera = this.obtenerCasosPapelera();
      const idx = papelera.findIndex(p => String(p.case_id || p.id).trim() === idStr);
      if (idx < 0) return false;

      const casoRestaurado = { ...papelera[idx] };
      delete casoRestaurado._fecha_eliminacion;
      delete casoRestaurado._eliminado_por;

      // Remover de DELETED_CASES_KEY
      const eliminados = this.obtenerCasosEliminados().filter(x => x !== idStr && x !== casoRestaurado.case_id && x !== casoRestaurado.id);
      localStorage.setItem(DELETED_CASES_KEY, JSON.stringify(eliminados));

      // Remover de papelera
      papelera.splice(idx, 1);
      localStorage.setItem("HNCH_TOX_PAPELERA_HISTORICO", JSON.stringify(papelera));

      // Reincorporar a la colección operativa
      const casos = this.obtenerCasos();
      casos.unshift(casoRestaurado);
      this.guardarCasos(casos, { motivo: "restauracion_caso" });
      return true;
    }
  };

  // Exportación Universal
  if (typeof module !== "undefined" && module.exports) {
    module.exports = MotorAlmacenamiento;
  }
  global.MotorAlmacenamiento = MotorAlmacenamiento;

  // Al iniciar el sistema en el navegador, disparar verificación y conciliación física
  if (typeof window !== "undefined") {
    setTimeout(function () {
      MotorAlmacenamiento.verificarMicroservicio().catch(function () {});
    }, 1200);
  }

})(typeof window !== "undefined" ? window : globalThis);
