/**
 * SISTEMA V2.0 DE TOXICOVIGILANCIA — HOSPITAL NACIONAL CAYETANO HEREDIA (HNCH)
 * CENTRO DE INFORMACIÓN Y ASISTENCIA TOXICOLÓGICA (CIAT)
 * 
 * ARCHIVO COMPARTIDO: js/buscador_dni.js
 * Motor universal de búsqueda por DNI / Historia Clínica y línea de tiempo longitudinal.
 * Codificación: UTF-8
 */

(function (global) {
  "use strict";

  /**
   * Normaliza un documento eliminando caracteres no alfanuméricos
   */
  function limpiarDocumento(doc) {
    if (!doc) return "";
    return String(doc).trim().replace(/[^\w]/g, "");
  }

  /**
   * Clasifica la modalidad y el tipo clínico de evento
   */
  function clasificarEventoClinico(modalidadTexto) {
    const mod = String(modalidadTexto || "").toLowerCase();
    if (mod.includes("evolucion") || mod.includes("evolución") || mod.includes("evo")) {
      return {
        tipo: "nota_evolucion",
        etiquetaCorta: "Nota de Evolución",
        categoria: "Evolución Clínica SOAP",
        badgeClass: "badge-interconsulta"
      };
    }
    if (mod.includes("tele")) {
      return {
        tipo: "teleinterconsulta",
        etiquetaCorta: "Teleinterconsulta",
        categoria: "Teleconsulta IPRESS",
        badgeClass: "badge-teleinterconsulta"
      };
    }
    if (mod.includes("consultorio") || mod.includes("ambulatorio") || mod.includes("control") || mod.includes("primera consulta")) {
      return {
        tipo: "consultorio",
        etiquetaCorta: "Consultorio Externo",
        categoria: "Cita Ambulatoria",
        badgeClass: "badge-consultorio"
      };
    }
    return {
      tipo: "interconsulta",
      etiquetaCorta: "Interconsulta",
      categoria: "Atención Aguda / Hospitalaria",
      badgeClass: "badge-interconsulta"
    };
  }

  const BuscadorDNI = {
    /**
     * Busca todos los episodios clínicos del paciente a través de los 3 módulos
     * (Interconsulta + Teleinterconsulta + Consultorio Externo)
     * @param {string|number} termino DNI, N° de Historia Clínica o nombre del paciente
     * @returns {Object|null} Perfil integral consolidado con línea de tiempo longitudinal
     */
    buscar: function (termino) {
      if (termino === null || termino === undefined) return null;
      const strTermino = String(termino).trim();
      const termLimpio = limpiarDocumento(strTermino);
      const termNorm = strTermino.toLowerCase();

      if (termLimpio.length < 3 && termNorm.length < 3) return null;

      // Obtener la colección centralizada de casos
      const todosCasos = (typeof MotorAlmacenamiento !== "undefined")
        ? MotorAlmacenamiento.obtenerCasos()
        : [];

      // Filtrar todos los eventos coincidentes del paciente sin importar el módulo de origen
      const episodios = todosCasos.filter(caso => {
        const hc = limpiarDocumento(caso.historia_clinica || caso.hc || caso.numero_historia);
        const dni = limpiarDocumento(caso.dni_paciente || caso.dni || caso.numero_documento || caso.numero_identificacion || caso.documento_identidad);
        const nombre = String(caso.nombre_paciente || caso.nombre || "").toLowerCase().trim();
        const caseId = String(caso.case_id || caso.id || "").toLowerCase();

        // 1. Coincidencia por DNI o Historia Clínica exacta
        if (termLimpio && (hc === termLimpio || dni === termLimpio)) return true;

        // 2. Coincidencia por nombre completo o parcial
        if (termNorm.length >= 4 && nombre.includes(termNorm)) return true;

        // 3. Coincidencia por identificador de caso
        if (caseId.includes(termNorm)) return true;

        return false;
      });

      if (episodios.length === 0) return null;

      // Ordenar cronológicamente (más reciente primero)
      episodios.sort((a, b) => {
        const fA = String(a.fecha_hora_registro || a.fecha_ingreso_hospitalario || a.fecha_ingreso || a.fecha_atencion || a.fecha_consulta || a.fecha || "");
        const fB = String(b.fecha_hora_registro || b.fecha_ingreso_hospitalario || b.fecha_ingreso || b.fecha_atencion || b.fecha_consulta || b.fecha || "");
        return fB.localeCompare(fA);
      });

      // Extraer datos filiatorios más recientes y consistentes
      const epMasReciente = episodios[0];
      const alergiasSet = new Set();
      const agentesPrevios = new Set();
      let tieneIntentoSuicida = false;
      let tieneExposicionOcupacional = false;
      const antidotosRecibidos = [];

      let conteoAgudos = 0;
      let conteoTeleconsultas = 0;
      let conteoAmbulatorios = 0;
      let conteoEvoluciones = 0;

      episodios.forEach(ep => {
        const clasif = clasificarEventoClinico(ep.modalidad);
        if (clasif.tipo === "interconsulta") conteoAgudos++;
        else if (clasif.tipo === "teleinterconsulta") conteoTeleconsultas++;
        else if (clasif.tipo === "consultorio") conteoAmbulatorios++;
        else if (clasif.tipo === "nota_evolucion") conteoEvoluciones++;

        // Alergias documentadas
        const al = ep.alergias_paciente || ep.ant_alergias || ep.alergias_medicamentosas || ep.antecedentes_alergias;
        if (al && String(al).trim() && !String(al).toLowerCase().includes("niega")) {
          alergiasSet.add(String(al).trim());
        }

        // Agentes toxicológicos
        if (ep.agente_principal) agentesPrevios.add(ep.agente_principal);
        if (ep.agente_especifico) agentesPrevios.add(ep.agente_especifico);

        // Intencionalidad / Conducta suicida
        if (ep.intencionalidad === "Autolesión/suicida" || String(ep.tipo_intoxicacion || "").toLowerCase().includes("suicid")) {
          tieneIntentoSuicida = true;
        }

        // Exposición laboral / ocupacional
        if (ep.intencionalidad === "Ocupacional" || String(ep.modalidad || "").toLowerCase().includes("ocupacional") || ep.exposicion_ocupacional) {
          tieneExposicionOcupacional = true;
        }

        // Antídotos recibidos
        if ((ep.antidoto_administrado === "Sí" || ep.antidoto_administrado === true) && ep.nombre_antidoto) {
          antidotosRecibidos.push({
            fecha: ep.fecha_hora_registro,
            antidoto: ep.nombre_antidoto,
            modalidad: ep.modalidad
          });
        }
      });

      return {
        documento: epMasReciente.historia_clinica || epMasReciente.dni_paciente || epMasReciente.dni || termLimpio,
        dni: epMasReciente.dni_paciente || epMasReciente.dni || "",
        historiaClinica: epMasReciente.historia_clinica || "",
        nombreCompleto: epMasReciente.nombre_paciente || "No consignado",
        edad: epMasReciente.edad_anios || "",
        sexo: epMasReciente.sexo || "",
        departamento: epMasReciente.region || "",
        provincia: epMasReciente.provincia_procedencia || "",
        distrito: epMasReciente.distrito_procedencia || "",
        procedenciaConsolidada: epMasReciente.procedencia_paciente || "",
        familiarACargo: epMasReciente.familiar_a_cargo || "",
        parentescoFamiliar: epMasReciente.parentesco_familiar_cargo || "",
        telefonoContacto: epMasReciente.celular_familiar_cargo || epMasReciente.telefono || "",
        alergias: Array.from(alergiasSet),
        agentesHistoricos: Array.from(agentesPrevios),

        // Métricas longitudinales
        totalEpisodios: episodios.length,
        estadisticas: {
          total: episodios.length,
          agudos: conteoAgudos,
          teleconsultas: conteoTeleconsultas,
          ambulatorios: conteoAmbulatorios,
          evoluciones: conteoEvoluciones
        },

        // Banderas clínicas transversales
        alertasClinicas: {
          intoxicacionesRecurrentes: episodios.length > 1,
          antecedenteSuicida: tieneIntentoSuicida,
          exposicionOcupacional: tieneExposicionOcupacional,
          tieneAlergiasDocumentadas: alergiasSet.size > 0,
          antidotosPrevios: antidotosRecibidos
        },

        // Episodios detallados ordenados cronológicamente (más reciente primero)
        episodios: episodios.map(ep => {
          const clasif = clasificarEventoClinico(ep.modalidad);
          return {
            case_id: ep.case_id || ep.id,
            modalidad: ep.modalidad || "Interconsulta",
            tipoModalidad: clasif.tipo,
            categoriaEvento: clasif.categoria,
            badgeClass: clasif.badgeClass,
            fecha: ep.fecha_hora_registro || ep.fecha_ingreso_hospitalario || ep.fecha_atencion || ep.fecha_consulta || ep.fecha,
            agente: ep.agente_principal || "No especificado",
            diagnostico: ep.diagnostico_1 || "Sin diagnóstico registrado",
            cie10: ep.cie10_1 || "",
            severidad: ep.pss_descripcion_calculada || ep.pss_nivel || ep.pop_severidad || ep.severidad || "No evaluada",
            medico: ep.medico_unidad_evaluador || ep.medico_evaluador || ep.medico_consultor_ciat || ep.medico_solicitante || "CIAT HNCH",
            destino: ep.destino_final || ep.destino_recomendado || ep.conclusion_destino || ep.recomendacion_principal || "En seguimiento",
            datosCrudos: ep
          };
        }),
        get historialCronologico() { return this.episodios; },
        get historialCompleto() { return this.episodios; }
      };
    },

    /**
     * Genera la estructura HTML visual para la línea de tiempo del paciente
     */
    renderizarLineaTiempoHtml: function (perfil) {
      if (!perfil || !perfil.episodios || perfil.episodios.length === 0) {
        return `<div class="panel"><p style="color:#666;font-style:italic;">No se encontraron antecedentes toxicológicos para este paciente.</p></div>`;
      }

      // Alertas críticas
      let alertasHtml = "";
      if (perfil.alertasClinicas.intoxicacionesRecurrentes) {
        alertasHtml += `<span class="badge sem-amarillo" style="margin-right:6px;">⚠️ Recurrente: ${perfil.estadisticas.total} atenciones registradas</span>`;
      }
      if (perfil.alertasClinicas.antecedenteSuicida) {
        alertasHtml += `<span class="badge sem-rojo" style="margin-right:6px;">🚨 Antecedente de Intento Suicida / Autolesión</span>`;
      }
      if (perfil.alertasClinicas.exposicionOcupacional) {
        alertasHtml += `<span class="badge sem-naranja" style="margin-right:6px;">🏭 Exposición Ocupacional a Tóxicos</span>`;
      }
      if (perfil.alertasClinicas.tieneAlergiasDocumentadas) {
        alertasHtml += `<span class="badge sem-naranja" style="margin-right:6px;">💊 Alergias: ${perfil.alergias.join("; ")}</span>`;
      }

      // Construcción de la línea secuencial de eventos
      let itemsHtml = "";
      perfil.episodios.forEach((ep, i) => {
        const fechaFormateada = ep.fecha ? new Date(ep.fecha).toLocaleString("es-PE", { dateStyle: "medium", timeStyle: "short" }) : "Fecha no registrada";

        itemsHtml += `
          <div class="timeline-item ${ep.tipoModalidad}">
            <div class="timeline-box">
              <div class="timeline-box-header">
                <div>
                  <span class="badge ${ep.badgeClass}">${ep.modalidad}</span>
                  <span style="font-size:11px;color:#64748b;margin-left:6px;">[${ep.categoriaEvento}]</span>
                  <strong style="margin-left:8px;color:#17365d;">${ep.agente}</strong>
                </div>
                <span style="color:#64748b;font-size:11px;">${fechaFormateada}</span>
              </div>
              <div style="font-size:12px;margin-top:6px;line-height:1.45;">
                <div><b>Diagnóstico:</b> ${ep.diagnostico} ${ep.cie10 ? `[${ep.cie10}]` : ""}</div>
                <div><b>Severidad / Escala:</b> ${ep.severidad}</div>
                <div><b>Médico evaluador:</b> ${ep.medico} · <b>Destino:</b> ${ep.destino}</div>
              </div>
            </div>
          </div>
        `;
      });

      return `
        <div class="panel" style="margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px;flex-wrap:wrap;gap:8px;">
            <div>
              <h4 style="margin:0 0 4px 0;color:#17365d;font-size:16px;">
                Línea de Tiempo Longitudinal: ${perfil.nombreCompleto}
              </h4>
              <div style="font-size:12px;color:#475569;">
                <b>HC:</b> ${perfil.historiaClinica || "—"} · <b>DNI:</b> ${perfil.dni || perfil.documento} · 
                <b>Edad / Sexo:</b> ${perfil.edad ? perfil.edad + " años" : "—"} / ${perfil.sexo || "—"} · 
                <b>Procedencia:</b> ${perfil.procedenciaConsolidada || "—"}
              </div>
            </div>
            <div style="display:flex;gap:6px;align-items:center;">
              <span class="badge badge-interconsulta">${perfil.estadisticas.agudos} Agudos</span>
              <span class="badge badge-teleinterconsulta">${perfil.estadisticas.teleconsultas} Tele</span>
              <span class="badge badge-consultorio">${perfil.estadisticas.ambulatorios} Ambulatorio</span>
            </div>
          </div>

          ${alertasHtml ? `<div style="margin:8px 0 12px 0;display:flex;flex-wrap:wrap;gap:6px;">${alertasHtml}</div>` : ""}

          <div class="timeline-container">
            ${itemsHtml}
          </div>
        </div>
      `;
    },

    /**
     * Conecta un input de DNI con el motor unificado de autocompletado y línea de tiempo
     */
    conectarInput: function (inputDni, opciones = {}) {
      const input = typeof inputDni === "string" ? document.getElementById(inputDni) : inputDni;
      if (!input) return;

      const callback = opciones.onPacienteEncontrado;
      const mapaCampos = opciones.mapaCampos || {
        nombre_paciente: "nombre_paciente",
        edad_anios: "edad_anios",
        sexo: "sexo",
        pais_procedencia: "pais_procedencia",
        region: "region",
        provincia_procedencia: "provincia_procedencia",
        distrito_procedencia: "distrito_procedencia",
        procedencia_paciente: "procedencia_paciente",
        familiar_a_cargo: "familiar_a_cargo",
        parentesco_familiar_cargo: "parentesco_familiar_cargo",
        celular_familiar_cargo: "celular_familiar_cargo"
      };

      let indicador = document.getElementById("dniAutocompletarBadge");
      if (!indicador) {
        indicador = document.createElement("div");
        indicador.id = "dniAutocompletarBadge";
        indicador.style.display = "none";
        indicador.style.marginTop = "4px";
        input.parentElement.appendChild(indicador);
      }

      function verificarDNI() {
        const val = input.value.trim();
        if (val.length < 4) {
          indicador.style.display = "none";
          return;
        }

        const perfil = BuscadorDNI.buscar(val);
        if (perfil) {
          indicador.innerHTML = `
            <div style="display:flex;align-items:center;gap:6px;background:#eef6ff;border:1px solid #8fb7df;border-radius:6px;padding:4px 8px;font-size:11.5px;color:#17365d;">
              <span>👤 <b>${perfil.nombreCompleto}</b> (${perfil.estadisticas.total} evento/s: ${perfil.estadisticas.agudos} agudos, ${perfil.estadisticas.teleconsultas} tele, ${perfil.estadisticas.ambulatorios} amb.)</span>
              <button type="button" id="btnAutocompletarDni" class="btn btn-primary btn-sm" style="padding:2px 6px;font-size:10.5px;margin-left:auto;">
                ⚡ Autocompletar datos
              </button>
            </div>
          `;
          indicador.style.display = "block";

          const btnAuto = document.getElementById("btnAutocompletarDni");
          if (btnAuto) {
            btnAuto.onclick = function (e) {
              e.preventDefault();
              BuscadorDNI.autocompletarFormulario(perfil, mapaCampos);
            };
          }

          if (typeof callback === "function") {
            callback(perfil);
          }
        } else {
          indicador.style.display = "none";
        }
      }

      input.addEventListener("blur", verificarDNI);
      input.addEventListener("change", verificarDNI);
    },

    /**
     * Rellena automáticamente los campos del formulario activo con los datos del perfil
     */
    autocompletarFormulario: function (perfil, mapaCampos) {
      if (!perfil || typeof perfil !== "object") return;

      const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el && val !== undefined && val !== null && val !== "") {
          el.value = val;
          el.dispatchEvent(new Event("change", { bubbles: true }));
          el.dispatchEvent(new Event("input", { bubbles: true }));
        }
      };

      if (mapaCampos.nombre_paciente) setVal(mapaCampos.nombre_paciente, perfil.nombreCompleto);
      if (mapaCampos.edad_anios) setVal(mapaCampos.edad_anios, perfil.edad);
      if (mapaCampos.sexo) setVal(mapaCampos.sexo, perfil.sexo);
      if (mapaCampos.region) setVal(mapaCampos.region, perfil.departamento);
      if (mapaCampos.provincia_procedencia) setVal(mapaCampos.provincia_procedencia, perfil.provincia);
      if (mapaCampos.distrito_procedencia) setVal(mapaCampos.distrito_procedencia, perfil.distrito);
      if (mapaCampos.procedencia_paciente) setVal(mapaCampos.procedencia_paciente, perfil.procedenciaConsolidada);
      if (mapaCampos.familiar_a_cargo) setVal(mapaCampos.familiar_a_cargo, perfil.familiarACargo);
      if (mapaCampos.parentesco_familiar_cargo) setVal(mapaCampos.parentesco_familiar_cargo, perfil.parentescoFamiliar);
      if (mapaCampos.celular_familiar_cargo) setVal(mapaCampos.celular_familiar_cargo, perfil.telefonoContacto);

      // Notificación visual de éxito
      const toast = document.createElement("div");
      toast.className = "toast success";
      toast.innerHTML = `<span>✓ Datos de <b>${perfil.nombreCompleto}</b> autocompletados correctamente.</span>`;
      document.body.appendChild(toast);
      setTimeout(() => toast.remove(), 3500);
    },

    /**
     * Auto-detección universal de parámetro DNI en la URL (?dni=... o ?buscar=...)
     * Permite iniciar atención con datos precargados desde el Portal Matriz a cualquier módulo:
     * - Interconsulta: #buscarDocNumero
     * - Teleinterconsulta: #search_dni_header_input
     * - Consultorio Externo: #search_dni_input
     */
    autoDetectarParametroURL: function (dniManual = null) {
      if (typeof window === "undefined" || !window.location) return;
      try {
        let dniParam = "";
        if (dniManual) {
          dniParam = String(dniManual).trim();
        } else if (window.location.search) {
          const params = new URLSearchParams(window.location.search);
          dniParam = (params.get("dni") || params.get("buscar") || params.get("documento") || params.get("doc") || params.get("hc") || params.get("numero_documento") || params.get("search") || "").trim();
        }
        if (!dniParam) return;

        const aplicarValor = (el) => {
          if (!el) return;
          el.value = dniParam;
          el.setAttribute("value", dniParam);
          try { el.dispatchEvent(new Event("input", { bubbles: true })); } catch(e){}
          try { el.dispatchEvent(new Event("change", { bubbles: true })); } catch(e){}
        };

        // 1. Interconsulta Hospitalaria (#buscarDocNumero)
        const inpBuscarDoc = document.getElementById("buscarDocNumero");
        if (inpBuscarDoc) {
          aplicarValor(inpBuscarDoc);
          const btnBuscarDoc = document.getElementById("btnBuscarDni") || document.getElementById("btnBuscarDoc");
          if (btnBuscarDoc) setTimeout(() => btnBuscarDoc.click(), 50);
        }
        const inpNumDoc = document.getElementById("numero_documento");
        if (inpNumDoc && !inpNumDoc.value) {
          aplicarValor(inpNumDoc);
        }

        // 2. Teleinterconsulta (#search_dni_header_input)
        const inpTeleSearch = document.getElementById("search_dni_header_input");
        if (inpTeleSearch) {
          aplicarValor(inpTeleSearch);
          const btnTeleSearch = document.getElementById("btnBuscarDni");
          if (btnTeleSearch) setTimeout(() => btnTeleSearch.click(), 50);
        }
        if (typeof global.alEscribirDni === "function") {
          global.alEscribirDni(dniParam);
        }

        // 3. Consultorio Externo (#search_dni_input)
        const inpCeSearch = document.getElementById("search_dni_input");
        if (inpCeSearch) {
          aplicarValor(inpCeSearch);
          const btnCeSearch = document.getElementById("btn_search_dni");
          if (btnCeSearch) setTimeout(() => btnCeSearch.click(), 50);
        }
        const inpCeDni = document.getElementById("dni");
        const inpEvoDni = document.getElementById("dni_paciente");
        if (inpEvoDni && !inpBuscarDoc && !inpCeSearch) {
          aplicarValor(inpEvoDni);
          const btnEvoBuscar = document.getElementById("btnBuscarDni");
          if (btnEvoBuscar) setTimeout(() => btnEvoBuscar.click(), 80);
        }
        if (inpCeDni && !inpCeDni.value) {
          aplicarValor(inpCeDni);
        }

        // 4. Bandeja Unificada Compartida (#filtroTexto)
        const inpFiltro = document.getElementById("filtroTexto");
        if (inpFiltro) {
          aplicarValor(inpFiltro);
        }
      } catch (e) {
        console.warn("Error en autoDetectarParametroURL:", e);
      }
    }
  };

  // Auto-iniciar al cargar el DOM en el navegador de inmediato
  if (typeof window !== "undefined") {
    if (document.readyState === "loading") {
      window.addEventListener("DOMContentLoaded", function () {
        BuscadorDNI.autoDetectarParametroURL();
      });
    } else {
      BuscadorDNI.autoDetectarParametroURL();
    }
  }

  // Exportación Universal
  if (typeof module !== "undefined" && module.exports) {
    module.exports = BuscadorDNI;
  }
  global.BuscadorDNI = BuscadorDNI;

})(typeof window !== "undefined" ? window : globalThis);
