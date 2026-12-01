/**
 * SISTEMA V2.0 DE TOXICOVIGILANCIA — HOSPITAL NACIONAL CAYETANO HEREDIA (HNCH)
 * CENTRO DE INFORMACIÓN Y ASISTENCIA TOXICOLÓGICA (CIAT)
 * 
 * ARCHIVO COMPARTIDO: Compartido/js/autenticacion.js
 * Módulo Institucional de Autenticación, Roles, Sesiones y Gestión de Personal Médico
 * Codificación: UTF-8
 */

(function (global) {
  "use strict";

  const USERS_STORAGE_KEY = "HNCH_TOX_USERS";
  const AUTH_USERS_V33_STORAGE_KEY = "HNCH_TOX_AUTH_USERS_V33";
  const SESSION_STORAGE_KEY = "HNCH_ACTIVE_SESSION";
  const CASES_STORAGE_KEY = "HNCH_TOX_OPERATIONAL_DB";
  const MEDICOS_STORAGE_KEY = "HNCH_TOX_MEDICOS_EVALUADORES";
  const EXCLUDED_USERS_KEY = "HNCH_AUTH_USUARIOS_ELIMINADOS";

  // Matriz canónica institucional de permisos granulares
  const PERMISOS_DEFAULT_RESIDENTE = {
    // BLOQUE A: VISTAS DEL MENÚ SUPERIOR
    dashboard: true,
    ver_casos: true,
    ver_seguimiento: true,
    ver_respaldo: false,
    ver_usuarios: false,
    ver_medicos: true,
    // BLOQUE B: ACCESO A MÓDULOS CLÍNICOS
    modulo_ce: true,
    modulo_ic: true,
    modulo_tic: true,
    modulo_evo: true,
    // BLOQUE C: ACCIONES Y AUDITORÍA
    exportar_excel: false,
    anular_casos: false,
    editar_casos: true
  };

  const PERMISOS_DEFAULT_ADMIN = {
    // BLOQUE A: VISTAS DEL MENÚ SUPERIOR
    dashboard: true,
    ver_casos: true,
    ver_seguimiento: true,
    ver_respaldo: true,
    ver_usuarios: true,
    ver_medicos: true,
    // BLOQUE B: ACCESO A MÓDULOS CLÍNICOS
    modulo_ce: true,
    modulo_ic: true,
    modulo_tic: true,
    modulo_evo: true,
    // BLOQUE C: ACCIONES Y AUDITORÍA
    exportar_excel: true,
    anular_casos: true,
    editar_casos: true
  };

  const PERMISOS_DEFAULT_ASISTENTE = {
    // BLOQUE A: VISTAS DEL MENÚ SUPERIOR
    dashboard: true,
    ver_casos: true,
    ver_seguimiento: true,
    ver_respaldo: false,
    ver_usuarios: false,
    ver_medicos: false,
    // BLOQUE B: ACCESO A MÓDULOS CLÍNICOS
    modulo_ce: true,
    modulo_ic: true,
    modulo_tic: true,
    modulo_evo: true,
    // BLOQUE C: ACCIONES Y AUDITORÍA
    exportar_excel: true,
    anular_casos: false,
    editar_casos: false
  };

  /**
   * Asegura que el usuario cuente con una matriz completa y uniforme de permisos y herramientas
   */
  function normalizarPermisosUsuario(user) {
    if (!user) return user;
    const esAdmin = (user.role === "admin" || user.username === "admin");
    const esAsistente = (user.role === "asistente");
    const baseDefault = esAdmin
      ? PERMISOS_DEFAULT_ADMIN
      : (esAsistente ? PERMISOS_DEFAULT_ASISTENTE : PERMISOS_DEFAULT_RESIDENTE);

    // Unificar permisos existentes (tanto de u.permisos como de u.herramientas)
    const existentes = {
      ...(user.herramientas || {}),
      ...(user.permisos || {})
    };

    const permisosFinales = {
      ...baseDefault,
      ...existentes
    };

    // Si es administrador institucional, garantizar siempre acceso total irrestricto
    if (esAdmin) {
      Object.keys(PERMISOS_DEFAULT_ADMIN).forEach(k => {
        permisosFinales[k] = true;
      });
    }

    user.permisos = permisosFinales;
    user.herramientas = permisosFinales; // Retrocompatibilidad garantizada con llamadas previas
    return user;
  }

  function obtenerExcluidos() {
    try {
      const raw = localStorage.getItem(EXCLUDED_USERS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function guardarExcluidos(lista) {
    try {
      localStorage.setItem(EXCLUDED_USERS_KEY, JSON.stringify(lista || []));
    } catch (e) {}
  }

  function obtenerMedicosCatalogo() {
    try {
      const raw = localStorage.getItem(MEDICOS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function guardarMedicosCatalogo(lista) {
    try {
      localStorage.setItem(MEDICOS_STORAGE_KEY, JSON.stringify(lista || []));
      try {
        localStorage.setItem("HNCH_TOX_USERS_LAST_UPDATE", Date.now().toString());
        if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
          window.dispatchEvent(new CustomEvent("hnch_usuarios_updated", { detail: { timestamp: Date.now() } }));
        }
      } catch (e) {}
    } catch (e) {}
  }

  // Semilla inicial institucional requerida
  const USUARIO_ADMIN_DEFAULT = {
    id: "usr-admin",
    username: "admin",
    password: "admin",
    role: "admin",
    nombre: "Administrador",
    nombres: "Administrador",
    apellidos: "",
    dni: "00000000",
    cmp: "34120",
    estado: "activo",
    debe_cambiar_password: false,
    permisos: { ...PERMISOS_DEFAULT_ADMIN },
    herramientas: { ...PERMISOS_DEFAULT_ADMIN },
    fecha_creacion: new Date().toISOString()
  };

  /**
   * Elimina diacríticos, tildes y caracteres especiales
   */
  function limpiarCadena(str) {
    if (!str) return "";
    return String(str)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase();
  }

  /**
   * Calcula la ruta relativa adecuada hacia un recurso destino según la profundidad del archivo actual
   */
  function calcularRutaRelativa(recurso) {
    const path = (function () { try { return decodeURIComponent(window.location.pathname.replace(/\\/g, "/")); } catch (e) { return window.location.pathname.replace(/\\/g, "/"); } })();
    // Si estamos en Compartido/vistas/
    if (path.includes("/compartido/vistas/") || path.includes("/Compartido/vistas/")) {
      return "../../" + recurso;
    }
    // Si estamos en una de las subcarpetas de modalidad
    if (
      path.includes("/interconsulta/") || path.includes("/Interconsulta/") ||
      path.includes("/teleinterconsulta/") || path.includes("/Teleinterconsulta/") ||
      path.includes("/consultorio externo/") || path.includes("/Consultorio Externo/") ||
      path.includes("/nota evolución/") || path.includes("/Nota Evolución/") ||
      path.includes("/Nota%20Evoluci%C3%B3n/") || path.includes("/nota%20evoluci%c3%b3n/")
    ) {
      return "../" + recurso;
    }
    // En la raíz
    return recurso;
  }

  const Autenticacion = {
    USERS_STORAGE_KEY,
    AUTH_USERS_V33_STORAGE_KEY,
    SESSION_STORAGE_KEY,
    PERMISOS_DEFAULT_RESIDENTE,
    PERMISOS_DEFAULT_ADMIN,
    PERMISOS_DEFAULT_ASISTENTE,

    /**
     * Emite un evento reactivo global y actualiza el timestamp en localStorage
     * para que todos los módulos y ventanas sincronizados refresquen sus listas.
     */
    notificarActualizacionUsuarios: function () {
      try {
        const ahora = Date.now().toString();
        localStorage.setItem("HNCH_TOX_USERS_LAST_UPDATE", ahora);
        if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
          window.dispatchEvent(new CustomEvent("hnch_usuarios_updated", { detail: { timestamp: Date.now() } }));
        }
      } catch (e) {}
    },

    /**
     * Normaliza y depura sufijos numéricos espurios en usernames (ej. jllerena2 -> jllerena)
     * cuando la base canónica está libre o pertenecía a una cuenta clon/fantasma de la misma persona.
     */
    normalizarUsernamesEspurios: function (usuarios) {
      if (!Array.isArray(usuarios)) return usuarios;
      let huboCambios = false;

      // 1. Purgar cuentas clones duplicadas para el mismo profesional
      const usuariosDepurados = [];
      const vistosIdMedico = new Set();
      const vistosDniReal = new Set();

      usuarios.forEach(u => {
        if (!u) return;
        if (u.role === "admin" || u.username === "admin") {
          usuariosDepurados.push(u);
          return;
        }

        if (u.id_medico) {
          if (vistosIdMedico.has(u.id_medico)) {
            huboCambios = true;
            return; // Omitir duplicado
          }
          vistosIdMedico.add(u.id_medico);
        }

        const dniStr = u.dni ? String(u.dni).trim() : "";
        if (dniStr && !dniStr.startsWith("1000000")) {
          if (vistosDniReal.has(dniStr)) {
            huboCambios = true;
            return; // Omitir duplicado por DNI
          }
          vistosDniReal.add(dniStr);
        }

        usuariosDepurados.push(u);
      });

      usuarios = usuariosDepurados;

      // 2. Corregir sufijos numéricos injustificados (ej. jllerena2 -> jllerena, ivega2 -> ivega)
      usuarios.forEach(u => {
        if (!u || !u.username || u.username === "admin") return;

        const match = String(u.username).match(/^([a-z]+)(\d+)$/i);
        if (!match) return;

        const base = match[1].toLowerCase();
        // Verificar si la base canónica está libre
        const colision = usuarios.find(otro => otro !== u && String(otro.username || "").toLowerCase() === base);

        if (!colision) {
          console.info(`[HNCH-AUTH] Corrigiendo username espurio: ${u.username} -> ${base} (${u.nombre})`);
          u.username = base;
          huboCambios = true;
        } else {
          // Si colisiona, verificar si es la misma persona
          const nomU = limpiarCadena(u.nombre);
          const nomCol = limpiarCadena(colision.nombre);
          const esMismaPersona = (nomU && nomCol && nomU === nomCol) || (u.dni && colision.dni && u.dni === colision.dni);
          if (esMismaPersona) {
            colision.username = `${base}_clon_${Date.now()}`;
            u.username = base;
            huboCambios = true;
          }
        }
      });

      if (huboCambios) {
        try {
          localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(usuarios));
        } catch (e) {}

        // Sincronizar sesión activa si cambió el username del usuario logueado
        try {
          const rawSes = sessionStorage.getItem(SESSION_STORAGE_KEY);
          if (rawSes) {
            const sesion = JSON.parse(rawSes);
            if (sesion && sesion.username) {
              const matchUser = usuarios.find(u => u.id === sesion.id || (u.dni && u.dni === sesion.dni));
              if (matchUser && matchUser.username !== sesion.username) {
                sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(matchUser));
              }
            }
          }
        } catch (e) {}
      }

      return usuarios;
    },

    /**
     * Inicializa o recupera el catálogo de usuarios sincronizado con Médicos Evaluadores
     */
    obtenerUsuarios: function () {
      try {
        let usuarios = [];
        let raw = localStorage.getItem(USERS_STORAGE_KEY);
        if (!raw) {
          raw = localStorage.getItem(AUTH_USERS_V33_STORAGE_KEY);
        }
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
              usuarios = parsed;
            }
          } catch (e) {}
        }
        if (usuarios.length === 0) {
          usuarios = [USUARIO_ADMIN_DEFAULT];
        }

        // Sanitización institucional: garantizar que el usuario administrador maestro siempre se denomine "Administrador"
        let huboCambiosAdmin = false;
        usuarios = usuarios.map(u => {
          if (u.username === "admin") {
            const nomLimpio = limpiarCadena(u.nombre);
            if (!u.nombre || nomLimpio.includes("moises") || nomLimpio.includes("torres")) {
              huboCambiosAdmin = true;
              return {
                ...u,
                nombre: "Administrador",
                nombres: "Administrador",
                apellidos: ""
              };
            }
          }
          return u;
        });

        // Garantizar matriz canónica de permisos en cada usuario cargado
        usuarios.forEach(u => normalizarPermisosUsuario(u));

        if (huboCambiosAdmin) {
          try {
            const dataStr = JSON.stringify(usuarios);
            localStorage.setItem(USERS_STORAGE_KEY, dataStr);
            localStorage.setItem(AUTH_USERS_V33_STORAGE_KEY, dataStr);
          } catch (e) {}
        }

        // Sincronizar automáticamente con el catálogo de Médicos Evaluadores CIAT
        usuarios = this.sincronizarColeccionConMedicos(usuarios);

        // Normalizar y corregir cualquier username espurio existente
        usuarios = this.normalizarUsernamesEspurios(usuarios);

        return usuarios;
      } catch (err) {
        console.error("Error al leer usuarios de localStorage:", err);
        return [USUARIO_ADMIN_DEFAULT];
      }
    },

    /**
     * Sincroniza la lista de usuarios con los médicos evaluadores existentes del CIAT
     */
    sincronizarColeccionConMedicos: function (usuarios) {
      if (!Array.isArray(usuarios)) usuarios = [USUARIO_ADMIN_DEFAULT];

      try {
        let medicos = obtenerMedicosCatalogo();

        const MEDICOS_PRED = [
          { id: "MED-001", genero: "Masculino", prefijo: "Dr.", nombres: "Moisés", apellidos: "Torres Maure", nombreCompleto: "Dr. Moisés Torres Maure", cmp: "34120", rne: "18940", cargo: "Director CIAT", activo: true },
          { id: "MED-002", genero: "Femenino", prefijo: "Dra.", nombres: "Elvia Ximena", apellidos: "Tapia Ibañez", nombreCompleto: "Dra. Elvia Ximena Tapia Ibañez", cmp: "", cargo: "Médico Evaluador CIAT", activo: true },
          { id: "MED-003", genero: "Masculino", prefijo: "Dr.", nombres: "Joel", apellidos: "Llerena Flores", nombreCompleto: "Dr. Joel Llerena Flores", cmp: "", cargo: "Médico Evaluador CIAT", activo: true },
          { id: "MED-004", genero: "Masculino", prefijo: "Dr.", nombres: "Igor Lludbick Thomas", apellidos: "Vega Cornejo", nombreCompleto: "Dr. Igor Lludbick Thomas Vega Cornejo", cmp: "", cargo: "Médico Evaluador CIAT", activo: true },
          { id: "MED-005", genero: "Masculino", prefijo: "Dr.", nombres: "David Roman", apellidos: "Espinoza Colonia", nombreCompleto: "Dr. David Roman Espinoza Colonia", cmp: "", cargo: "Médico Evaluador CIAT", activo: true },
          { id: "MED-006", genero: "Masculino", prefijo: "Dr.", nombres: "Gerson", apellidos: "Vilca Ayllon", nombreCompleto: "Dr. Gerson Vilca Ayllon", dni: "46997151", cmp: "78491", rne: "35120", cargo: "Médico Evaluador CIAT", activo: true }
        ];

        if (!Array.isArray(medicos)) {
          medicos = [];
        }

        let excluidos = obtenerExcluidos();

        // Merge inteligente de MEDICOS_PRED con el catálogo existente en localStorage
        let catalogoModificado = false;
        MEDICOS_PRED.forEach(pred => {
          const predNomLimpio = limpiarCadena(pred.nombreCompleto || `${pred.nombres} ${pred.apellidos}`).toLowerCase();
          const predDni = pred.dni ? String(pred.dni).trim() : "";
          const idx = medicos.findIndex(m => {
            if (pred.id && m.id && pred.id === m.id) return true;
            if (predDni && m.dni && predDni === String(m.dni).trim()) return true;
            const mNomLimpio = limpiarCadena(m.nombreCompleto || `${m.nombres || ''} ${m.apellidos || ''}`).toLowerCase();
            return mNomLimpio && (mNomLimpio === predNomLimpio || (predNomLimpio.includes("gerson vilca") && mNomLimpio.includes("gerson vilca")));
          });

          // Verificar si el médico está registrado en la lista de exclusión (HNCH_AUTH_USUARIOS_ELIMINADOS)
          const estaEnExcluidos = excluidos.some(e => {
            if (e.id_medico && pred.id && e.id_medico === pred.id) return true;
            if (predDni && !predDni.startsWith("1000000") && e.dni && String(e.dni).trim() === predDni) return true;
            const eNomLimpio = String(e.nomLimpio || "").toLowerCase();
            const eUser = String(e.username || "").toLowerCase();
            if (eNomLimpio && (eNomLimpio === predNomLimpio || (predNomLimpio.includes("gerson vilca") && eNomLimpio.includes("gerson vilca")))) return true;
            if (eUser === "gvilca" && pred.id === "MED-006") return true;
            return false;
          });

          if (idx === -1) {
            // Solo agregar si NO está en la lista de eliminados
            if (!estaEnExcluidos) {
              medicos.push({ ...pred });
              catalogoModificado = true;
            }
          } else {
            // Si el médico tiene activo === false en el catálogo O está registrado en HNCH_AUTH_USUARIOS_ELIMINADOS,
            // RESPETAR la eliminación: NO cambiarlo a activo: true, NO removerlo de HNCH_AUTH_USUARIOS_ELIMINADOS y NO volver a crear su usuario.
            const m = medicos[idx];
            if (m.activo === false || estaEnExcluidos) {
              if (m.activo !== false) {
                m.activo = false;
                catalogoModificado = true;
              }
            } else {
              // Médico activo y legítimo: sincronizar campos si faltan
              if (predDni && (!m.dni || String(m.dni).startsWith("1000000"))) {
                m.dni = predDni;
                catalogoModificado = true;
              }
              if (pred.cmp && !m.cmp) {
                m.cmp = pred.cmp;
                catalogoModificado = true;
              }
              if (pred.rne && !m.rne) {
                m.rne = pred.rne;
                catalogoModificado = true;
              }
            }
          }
        });

        if (catalogoModificado) {
          guardarMedicosCatalogo(medicos);
        }

        // Purgar de la colección de usuarios en memoria cualquier cuenta que coincida con la lista de exclusión
        usuarios = usuarios.filter(u => {
          if (u.role === "admin") return true;
          const uNomLimpio = limpiarCadena(u.nombre || "").toLowerCase();
          const uUser = String(u.username || "").toLowerCase();
          const uDni = u.dni ? String(u.dni).trim() : "";
          const esExcluido = excluidos.some(e => {
            if (e.username && String(e.username).toLowerCase() === uUser) return true;
            if (uDni && uDni !== "00000000" && !uDni.startsWith("1000000") && e.dni && String(e.dni).trim() === uDni) return true;
            if (uNomLimpio && e.nomLimpio && String(e.nomLimpio).toLowerCase() === uNomLimpio) return true;
            if (u.id_medico && e.id_medico && u.id_medico === e.id_medico) return true;
            return false;
          });
          return !esExcluido;
        });

        let huboCambios = false;
        let huboCambiosCatalogo = false;

        medicos.forEach((med, idx) => {
          const primNom = String(med.nombres || "").trim();
          const primApe = String(med.apellidos || "").trim();
          const nomComp = String(med.nombreCompleto || `${med.prefijo || 'Dr(a).'} ${primNom} ${primApe}`).trim();
          const nomLimpio = limpiarCadena(nomComp);
          const medDni = med.dni ? String(med.dni).trim() : "";

          // Si es médico de jefatura maestro existente en catálogo (Dr. Moisés Torres), no generar cuenta residente duplicada
          if (nomLimpio.includes("moises") || nomLimpio.includes("torres maure")) {
            return;
          }

          // REGLA CRÍTICA 1: Si el médico está inactivo en catálogo, OMITIRLO
          if (med.activo === false) {
            return;
          }

          // REGLA CRÍTICA 2: Si el médico coincide con un usuario eliminado (lista de exclusión), OMITIRLO
          const estaEliminado = excluidos.some(e => {
            if (e.id_medico && med.id && e.id_medico === med.id) return true;
            if (medDni && !medDni.startsWith("1000000") && e.dni && e.dni === medDni) return true;
            if (e.nomLimpio && (e.nomLimpio === nomLimpio || (primApe && e.nomLimpio.includes(limpiarCadena(primApe)) && primNom && e.nomLimpio.includes(limpiarCadena(primNom.split(" ")[0]))))) return true;
            return false;
          });

          if (estaEliminado) {
            return;
          }

          const esDraXimena = (med.id === "MED-002") || (nomLimpio.includes("ximena") && nomLimpio.includes("tapia"));

          // Verificar si ya existe este médico en la nómina de usuarios
          const userExistente = usuarios.find(u => {
            if (u.username === "admin") return false;
            if (u.id_medico && med.id && u.id_medico === med.id) return true;
            if (esDraXimena && (String(u.username || "").toLowerCase() === "xtapia" || String(u.username || "").toLowerCase() === "etapia")) return true;
            if (medDni && !medDni.startsWith("1000000") && u.dni && String(u.dni).trim() === medDni) return true;
            const uNomLimpio = limpiarCadena(u.nombre);
            if (uNomLimpio && (uNomLimpio === nomLimpio || (primApe && uNomLimpio.includes(limpiarCadena(primApe)) && primNom && uNomLimpio.includes(limpiarCadena(primNom.split(" ")[0]))))) {
              return true;
            }
            return false;
          });

          if (userExistente) {
            // Si es Dra. Ximena, garantizar rol y herramientas de Administrador
            if (esDraXimena) {
              if (userExistente.role !== "admin") {
                userExistente.role = "admin";
                huboCambios = true;
              }
              if (!userExistente.cargo || userExistente.cargo === "Médico Evaluador CIAT") {
                userExistente.cargo = "Administrador CIAT";
                huboCambios = true;
              }
              if (!userExistente.permisos || !userExistente.permisos.anular_casos) {
                userExistente.permisos = { ...PERMISOS_DEFAULT_ADMIN };
                userExistente.herramientas = { ...PERMISOS_DEFAULT_ADMIN };
                huboCambios = true;
              }
            }

            // Sincronizar DNI y CMP reales en vez de mantener 1000000X
            if (medDni && !medDni.startsWith("1000000") && (!userExistente.dni || userExistente.dni.startsWith("1000000"))) {
              userExistente.dni = medDni;
              if (userExistente.password && userExistente.password.startsWith("1000000")) {
                userExistente.password = medDni;
              }
              huboCambios = true;
            } else if (userExistente.dni && !userExistente.dni.startsWith("1000000") && (!medDni || medDni.startsWith("1000000"))) {
              med.dni = userExistente.dni;
              huboCambiosCatalogo = true;
            }

            if (med.cmp && userExistente.cmp !== med.cmp) {
              userExistente.cmp = med.cmp;
              huboCambios = true;
            } else if (userExistente.cmp && !med.cmp) {
              med.cmp = userExistente.cmp;
              huboCambiosCatalogo = true;
            }

            if (!userExistente.id_medico && med.id) {
              userExistente.id_medico = med.id;
              huboCambios = true;
            }

            // Saneamiento proactivo si el usuario existente arrastra un sufijo numérico espurio (ej. jllerena2)
            const primNomToken = primNom.split(" ")[0] || "medico";
            const primApeToken = primApe.split(" ")[0] || "evaluador";
            const nomBase = esDraXimena ? "xtapia" : (limpiarCadena(primNomToken).charAt(0) + limpiarCadena(primApeToken)).replace(/[^a-z0-9]/g, "");
            if (nomBase && userExistente.username && userExistente.username.toLowerCase() !== nomBase) {
              const matchNum = String(userExistente.username).match(/^([a-z]+)\d+$/i);
              if (matchNum && (matchNum[1].toLowerCase() === nomBase || matchNum[1].toLowerCase() === "etapia")) {
                const ocupadoPorOtro = usuarios.find(x => x !== userExistente && String(x.username || "").toLowerCase() === nomBase);
                if (!ocupadoPorOtro) {
                  userExistente.username = nomBase;
                  huboCambios = true;
                }
              }
            }
          } else {
            // Generar usuario con credenciales iniciales para el médico evaluador activo
            const firstTokenNom = esDraXimena ? "Ximena" : (primNom.split(" ")[0] || "medico");
            const firstTokenApe = primApe.split(" ")[0] || `evaluador${idx + 1}`;
            const usernameGenerado = esDraXimena ? "xtapia" : this.generarUsernameResidente(firstTokenNom, firstTokenApe, null, usuarios);
            const dniAsignado = (medDni && !medDni.startsWith("1000000")) ? medDni : `1000000${idx + 1}`;

            const rolAsignado = esDraXimena ? "admin" : "residente";
            const cargoAsignado = esDraXimena ? "Administrador CIAT" : (med.cargo || "Médico Evaluador CIAT");
            const permisosAsignados = esDraXimena
              ? { ...PERMISOS_DEFAULT_ADMIN }
              : { ...PERMISOS_DEFAULT_RESIDENTE };

            const nuevoUsuario = {
              id: med.id ? `usr-${med.id}` : ("usr-" + Date.now() + "-" + Math.floor(1000 + Math.random() * 9000)),
              id_medico: med.id || null,
              username: usernameGenerado,
              password: dniAsignado, // Contraseña provisional = DNI
              role: rolAsignado,
              genero: med.genero || (esDraXimena ? "Femenino" : "Masculino"),
              prefijo: med.prefijo || (esDraXimena ? "Dra." : "Dr."),
              nombre: nomComp || `Dr(a). ${primNom} ${primApe}`,
              nombres: primNom,
              apellidos: primApe,
              dni: dniAsignado,
              cmp: med.cmp || "",
              rne: med.rne || "",
              cargo: cargoAsignado,
              estado: "activo",
              debe_cambiar_password: true,
              permisos: permisosAsignados,
              herramientas: permisosAsignados,
              fecha_creacion: new Date().toISOString()
            };

            usuarios.push(nuevoUsuario);
            huboCambios = true;
          }
        });

        if (huboCambiosCatalogo) {
          guardarMedicosCatalogo(medicos);
        }

        if (huboCambios) {
          const dataStr = JSON.stringify(usuarios);
          localStorage.setItem(USERS_STORAGE_KEY, dataStr);
          localStorage.setItem(AUTH_USERS_V33_STORAGE_KEY, dataStr);
        }

        return usuarios;
      } catch (err) {
        console.error("Error al sincronizar usuarios con catálogo médico:", err);
        return usuarios;
      }
    },

    /**
     * Guarda la lista de usuarios
     */
    guardarUsuarios: function (usuarios) {
      try {
        if (!Array.isArray(usuarios)) return false;
        usuarios.forEach(u => normalizarPermisosUsuario(u));
        const dataStr = JSON.stringify(usuarios);
        localStorage.setItem(USERS_STORAGE_KEY, dataStr);
        localStorage.setItem(AUTH_USERS_V33_STORAGE_KEY, dataStr);
        this.notificarActualizacionUsuarios();
        return true;
      } catch (err) {
        console.error("Error al guardar usuarios en localStorage:", err);
        return false;
      }
    },

    /**
     * Obtiene la sesión activa actual desde sessionStorage
     */
    obtenerSesionActual: function () {
      try {
        const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
        if (!raw) return null;
        let sesion = JSON.parse(raw);
        if (sesion && sesion.username === "admin") {
          const nomLimpio = limpiarCadena(sesion.nombre);
          if (!sesion.nombre || nomLimpio.includes("moises") || nomLimpio.includes("torres")) {
            sesion.nombre = "Administrador";
            sesion.nombres = "Administrador";
            sesion.apellidos = "";
            try { sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sesion)); } catch (e) {}
          }
        }
        return sesion;
      } catch (err) {
        console.error("Error al leer sesión activa:", err);
        return null;
      }
    },

    /**
     * Establece la sesión activa en sessionStorage
     */
    establecerSesionActiva: function (usuario) {
      if (!usuario) return false;
      try {
        const copiaSegura = { ...usuario };
        delete copiaSegura.password; // No persistir contraseña en la sesión activa
        sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(copiaSegura));
        return true;
      } catch (err) {
        console.error("Error al guardar sesión activa:", err);
        return false;
      }
    },

    /**
     * Valida credenciales e inicia sesión
     * @returns {Object} { success: boolean, user: Object|null, debeCambiarPassword: boolean, error?: string }
     */
    iniciarSesion: function (username, password) {
      const uLimpio = String(username || "").trim().toLowerCase();
      const pLimpio = String(password || "").trim();

      if (!uLimpio || !pLimpio) {
        return {
          success: false,
          user: null,
          debeCambiarPassword: false,
          error: "Por favor complete todos los campos de acceso."
        };
      }

      const usuarios = this.obtenerUsuarios();
      const encontrado = usuarios.find(u => {
        const uUser = String(u.username || "").toLowerCase();
        if (uUser === uLimpio) return true;
        // Dra. Ximena puede ingresar con 'xtapia' o 'etapia'
        if (u.id_medico === "MED-002" && (uLimpio === "xtapia" || uLimpio === "etapia")) return true;
        return false;
      });

      if (!encontrado || String(encontrado.password || "").trim() !== pLimpio) {
        return {
          success: false,
          user: null,
          debeCambiarPassword: false,
          error: "Usuario o contraseña incorrectos."
        };
      }

      // Validar estado de la cuenta
      if (encontrado.estado === "inactivo") {
        return {
          success: false,
          user: null,
          debeCambiarPassword: false,
          error: "Esta cuenta se encuentra inactiva. Comuníquese con la Jefatura CIAT para su reactivación."
        };
      }

      if (encontrado.estado === "archivado") {
        return {
          success: false,
          user: null,
          debeCambiarPassword: false,
          error: "Esta cuenta se encuentra archivada en el histórico. Comuníquese con la Jefatura CIAT."
        };
      }

      // Si debe cambiar password
      if (encontrado.debe_cambiar_password) {
        return {
          success: true,
          user: encontrado,
          debeCambiarPassword: true
        };
      }

      // Sesión exitosa regular
      this.establecerSesionActiva(encontrado);
      return {
        success: true,
        user: encontrado,
        debeCambiarPassword: false
      };
    },

    /**
     * Actualiza la contraseña del usuario y apaga la bandera debe_cambiar_password
     */
    cambiarPassword: function (username, nuevoPassword, forzarProximoCambio = false) {
      const uLimpio = String(username || "").trim().toLowerCase();
      const pNuevo = String(nuevoPassword || "").trim();

      if (!pNuevo) {
        return { success: false, error: "La nueva contraseña no puede estar vacía." };
      }
      if (pNuevo.length < 4) {
        return { success: false, error: "La contraseña debe tener al menos 4 caracteres." };
      }

      const usuarios = this.obtenerUsuarios();
      const idx = usuarios.findIndex(u => String(u.username || "").toLowerCase() === uLimpio);

      if (idx === -1) {
        return { success: false, error: "Usuario no encontrado." };
      }

      usuarios[idx].password = pNuevo;
      usuarios[idx].debe_cambiar_password = !!forzarProximoCambio;
      usuarios[idx].fecha_cambio_password = new Date().toISOString();

      this.guardarUsuarios(usuarios);

      // Si la sesión activa corresponde a este usuario, actualizarla
      const sesionActual = this.obtenerSesionActual();
      if (sesionActual && String(sesionActual.username || "").toLowerCase() === uLimpio) {
        this.establecerSesionActiva(usuarios[idx]);
      }

      return { success: true, user: usuarios[idx] };
    },

    /**
     * Cierra la sesión activa y redirige al login
     */
    cerrarSesion: function () {
      try {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
      } catch (e) {
        console.error(e);
      }
      const rutaLogin = calcularRutaRelativa("login.html");
      window.location.href = rutaLogin;
    },

    /**
     * Verifica acceso a una página protegida
     * @param {boolean} soloAdmin Si es true, solo administradores pueden ingresar
     */
    verificarAccesoProtegido: function (soloAdmin = false) {
      const sesion = this.obtenerSesionActual();
      if (!sesion) {
        const rutaLogin = calcularRutaRelativa("login.html");
        window.location.replace(rutaLogin);
        return false;
      }

      if (soloAdmin && sesion.role !== "admin") {
        const rutaInicio = calcularRutaRelativa("index.html");
        alert("Acceso denegado: Se requieren permisos de Jefatura / Administrador para ingresar a esta sección.");
        window.location.replace(rutaInicio);
        return false;
      }

      return true;
    },

    /**
     * Genera la vista previa o valor del nombre de usuario para un residente
     * Regla: 1ª letra del primer nombre + primer apellido juntos en minúsculas y sin acentos
     * Con resolución de homónimos
     */
    generarUsernameResidente: function (nombres, apellidos, excludeUserId = null, listaUsuarios = null) {
      const primNom = limpiarCadena(nombres).split(" ").filter(Boolean)[0] || "u";
      const primApe = limpiarCadena(apellidos).split(" ").filter(Boolean)[0] || "residente";

      const inicial = primNom.charAt(0);
      const base = (inicial + primApe).replace(/[^a-z0-9]/g, "");

      // NUNCA llamar a this.obtenerUsuarios() aquí para evitar recursión y re-entrancia.
      let usuarios = listaUsuarios;
      if (!Array.isArray(usuarios)) {
        try {
          const raw = localStorage.getItem(USERS_STORAGE_KEY);
          usuarios = raw ? JSON.parse(raw) : [];
        } catch (e) {
          usuarios = [];
        }
      }

      const primNomBuscado = limpiarCadena(primNom);
      const primApeBuscado = limpiarCadena(primApe);

      const existentes = new Set();
      (Array.isArray(usuarios) ? usuarios : []).forEach(u => {
        if (!u || !u.username) return;
        if (excludeUserId && u.id === excludeUserId) return;

        // Si es la misma persona (mismo nombre y primer apellido), no debe competir contra sí misma
        const uNomLimpio = limpiarCadena(u.nombre || `${u.nombres || ''} ${u.apellidos || ''}`);
        if (uNomLimpio && uNomLimpio.includes(primApeBuscado) && uNomLimpio.includes(primNomBuscado)) {
          return;
        }

        existentes.add(String(u.username).trim().toLowerCase());
      });

      if (!existentes.has(base)) {
        return base;
      }

      let contador = 2;
      while (existentes.has(`${base}${contador}`)) {
        contador++;
      }
      return `${base}${contador}`;
    },

    /**
     * Crea o actualiza un usuario residente o administrador médico evitando duplicados y cuentas clones
     */
    crearUsuarioResidente: function ({ nombres, apellidos, dni, cmp, genero = "Masculino", rne = "", cargo = "", rol = "residente", role = null, tipo_residente = "rotante" }) {
      const nom = String(nombres || "").trim();
      const ape = String(apellidos || "").trim();
      const d = String(dni || "").trim();
      const c = String(cmp || "").trim();
      const r = String(rne || "").trim();
      const car = String(cargo || "").trim();
      const rolRaw = String(role || rol || "residente").trim().toLowerCase();
      const rolFinal = (rolRaw === "admin" || rolRaw === "asistente") ? rolRaw : "residente";

      if (!nom) {
        return { success: false, error: "El campo Nombres es obligatorio." };
      }
      if (!ape) {
        return { success: false, error: "El campo Apellidos es obligatorio." };
      }
      if (!d || !/^\d{8}$/.test(d)) {
        return { success: false, error: "El DNI es obligatorio y debe contener exactamente 8 dígitos numéricos." };
      }

      const genLimpio = String(genero || "").trim().toLowerCase();
      const esFem = genLimpio === "femenino" || genLimpio === "dra." || genLimpio === "dra";
      let prefijo = esFem ? "Dra." : "Dr.";
      if (rolFinal === "asistente" && (genLimpio === "ninguno" || genLimpio === "sin_prefijo" || !genero)) {
        prefijo = "";
      }
      const generoAsignado = esFem ? "Femenino" : "Masculino";
      const nombreCompleto = prefijo ? `${prefijo} ${nom} ${ape}` : `${nom} ${ape}`;
      const cargoAsignado = car || (
        rolFinal === "admin"
          ? "Administrador CIAT"
          : (rolFinal === "asistente" ? "Asistente CIAT" : "Médico Residente CIAT")
      );

      const usuarios = this.obtenerUsuarios();

      // Sanitizar comparaciones
      const nomLimpioNuevo = limpiarCadena(`${nom} ${ape}`);
      const primNomLimpio = limpiarCadena(nom).split(" ")[0];
      const primApeLimpio = limpiarCadena(ape).split(" ")[0];

      // Buscar si ya existe una cuenta asociada a este usuario:
      // a) Mismo DNI
      // b) Mismo nombre completo normalizado
      // c) Cuenta precargada con DNI ficticio 1000000X cuyo nombre coincida
      let cuentaExistente = usuarios.find(u => {
        if (u.username && u.username.toLowerCase() === "admin") return false;
        if (u.dni && String(u.dni).trim() === d) return true;
        const uNomLimpio = limpiarCadena(u.nombre);
        if (uNomLimpio && uNomLimpio === nomLimpioNuevo) return true;
        if (u.dni && String(u.dni).startsWith("1000000")) {
          if (uNomLimpio.includes(primApeLimpio) && uNomLimpio.includes(primNomLimpio)) {
            return true;
          }
        }
        return false;
      });

      let resUser = null;
      let esActualizacion = false;

      if (cuentaExistente) {
        // En lugar de generar un clon (ej: gvilca2), ACTUALIZAR la cuenta existente
        cuentaExistente.dni = d;
        cuentaExistente.cmp = c || cuentaExistente.cmp || "";
        cuentaExistente.rne = r || cuentaExistente.rne || "";
        cuentaExistente.genero = generoAsignado;
        cuentaExistente.prefijo = prefijo;
        cuentaExistente.nombre = nombreCompleto;
        cuentaExistente.nombres = nom;
        cuentaExistente.apellidos = ape;
        cuentaExistente.role = rolFinal;
        cuentaExistente.cargo = cargoAsignado;
        cuentaExistente.password = d; // Actualizar contraseña provisional con el DNI real
        cuentaExistente.estado = "activo";
        cuentaExistente.debe_cambiar_password = true;
        if (rolFinal === "residente" && tipo_residente) {
          cuentaExistente.tipo_residente = tipo_residente;
        } else if (rolFinal !== "residente") {
          cuentaExistente.tipo_residente = "";
        }

        if (rolFinal === "admin") {
          cuentaExistente.permisos = { ...PERMISOS_DEFAULT_ADMIN };
          cuentaExistente.herramientas = { ...PERMISOS_DEFAULT_ADMIN };
        } else if (rolFinal === "asistente") {
          cuentaExistente.permisos = { ...PERMISOS_DEFAULT_ASISTENTE };
          cuentaExistente.herramientas = { ...PERMISOS_DEFAULT_ASISTENTE };
        } else if (!cuentaExistente.permisos) {
          cuentaExistente.permisos = { ...PERMISOS_DEFAULT_RESIDENTE };
          cuentaExistente.herramientas = { ...PERMISOS_DEFAULT_RESIDENTE };
        }

        resUser = cuentaExistente;
        esActualizacion = true;
      } else {
        // No existe: generar nuevo usuario
        const usernameGenerado = this.generarUsernameResidente(nom, ape, null, usuarios);
        const permisosIniciales = rolFinal === "admin"
          ? { ...PERMISOS_DEFAULT_ADMIN }
          : (rolFinal === "asistente" ? { ...PERMISOS_DEFAULT_ASISTENTE } : { ...PERMISOS_DEFAULT_RESIDENTE });

        const nuevoResidente = {
          id: "usr-" + Date.now() + "-" + Math.floor(1000 + Math.random() * 9000),
          username: usernameGenerado,
          password: d, // La contraseña inicial es su propio DNI
          role: rolFinal,
          genero: generoAsignado,
          prefijo: prefijo,
          nombre: nombreCompleto,
          nombres: nom,
          apellidos: ape,
          dni: d,
          cmp: c,
          rne: r,
          cargo: cargoAsignado,
          tipo_residente: rolFinal === "residente" ? (tipo_residente || "rotante") : "",
          estado: "activo",
          debe_cambiar_password: true,
          permisos: permisosIniciales,
          herramientas: permisosIniciales,
          fecha_creacion: new Date().toISOString()
        };

        usuarios.push(nuevoResidente);
        resUser = nuevoResidente;
      }

      this.guardarUsuarios(usuarios);

      // Sincronizar catálogo HNCH_TOX_MEDICOS_EVALUADORES
      try {
        let listaMed = obtenerMedicosCatalogo();
        let medEncontrado = listaMed.find(m => {
          if (resUser.id_medico && m.id === resUser.id_medico) return true;
          if (m.dni && (String(m.dni).trim() === d || (resUser.id_medico && m.id === resUser.id_medico))) return true;
          if (c && m.cmp && m.cmp === c) return true;
          const mNomLimpio = limpiarCadena(m.nombreCompleto || `${m.nombres || ''} ${m.apellidos || ''}`);
          if (mNomLimpio && (mNomLimpio === nomLimpioNuevo || (mNomLimpio.includes(primApeLimpio) && mNomLimpio.includes(primNomLimpio)))) {
            return true;
          }
          return false;
        });

        if (medEncontrado) {
          medEncontrado.genero = generoAsignado;
          medEncontrado.prefijo = prefijo;
          medEncontrado.dni = d;
          medEncontrado.cmp = c || medEncontrado.cmp || "";
          if (r) medEncontrado.rne = r;
          if (car) medEncontrado.cargo = car;
          medEncontrado.nombres = nom;
          medEncontrado.apellidos = ape;
          medEncontrado.nombreCompleto = `${prefijo} ${nom} ${ape}`;
          medEncontrado.activo = true;
          if (!resUser.id_medico && medEncontrado.id) {
            resUser.id_medico = medEncontrado.id;
            this.guardarUsuarios(usuarios);
          }
        } else {
          const nuevoMedId = "MED-" + Date.now().toString().slice(-4);
          listaMed.push({
            id: nuevoMedId,
            genero: generoAsignado,
            prefijo: prefijo,
            nombres: nom,
            apellidos: ape,
            nombreCompleto: `${prefijo} ${nom} ${ape}`,
            dni: d,
            cmp: c || "",
            rne: r || "",
            cargo: car || "Médico Residente CIAT",
            activo: true
          });
          resUser.id_medico = nuevoMedId;
          this.guardarUsuarios(usuarios);
        }

        guardarMedicosCatalogo(listaMed);
      } catch (errMed) {
        console.warn("No se pudo sincronizar residente en catálogo de evaluadores:", errMed);
      }

      // Si estaba en la lista de exclusión (HNCH_AUTH_USUARIOS_ELIMINADOS), removerlo
      try {
        let excluidos = obtenerExcluidos();
        const prevLen = excluidos.length;
        excluidos = excluidos.filter(e => {
          if (e.username && e.username.toLowerCase() === resUser.username.toLowerCase()) return false;
          if (e.dni && String(e.dni).trim() === d) return false;
          if (e.nomLimpio && (e.nomLimpio === nomLimpioNuevo || (e.nomLimpio.includes(primApeLimpio) && e.nomLimpio.includes(primNomLimpio)))) return false;
          if (resUser.id_medico && e.id_medico && e.id_medico === resUser.id_medico) return false;
          return true;
        });
        if (excluidos.length !== prevLen) {
          guardarExcluidos(excluidos);
        }
      } catch (errExc) {
        console.error("Error al limpiar usuario de lista de exclusión:", errExc);
      }

      return {
        success: true,
        actualizado: esActualizacion,
        user: resUser,
        mensaje: esActualizacion
          ? `Cuenta existente "${resUser.username}" actualizada y reactivada exitosamente. DNI real: ${d}, contraseña provisional: ${d}.`
          : `Usuario residente "${resUser.username}" creado exitosamente (${resUser.nombre}). Contraseña inicial: ${d}.`
      };
    },

    /**
     * Alias institucional para crearUsuarioResidente
     */
    registrarResidente: function (datos) {
      return this.crearUsuarioResidente(datos);
    },

    /**
     * Modifica los datos profesionales de un médico generado previamente
     */
    actualizarDatosMedico: function (username, { nombres, apellidos, dni, cmp, genero, rne, cargo, rol, role, tipo_residente }) {
      const uLimpio = String(username || "").trim().toLowerCase();
      const nom = String(nombres || "").trim();
      const ape = String(apellidos || "").trim();
      const d = String(dni || "").trim();
      const c = String(cmp || "").trim();
      const r = String(rne || "").trim();
      const car = String(cargo || "").trim();

      if (!nom) {
        return { success: false, error: "El campo Nombres es obligatorio." };
      }
      if (!ape) {
        return { success: false, error: "El campo Apellidos es obligatorio." };
      }
      if (!d || !/^\d{8}$/.test(d)) {
        return { success: false, error: "El DNI es obligatorio y debe contener exactamente 8 dígitos numéricos." };
      }

      const usuarios = this.obtenerUsuarios();
      const idx = usuarios.findIndex(u => String(u.username || "").toLowerCase() === uLimpio);

      if (idx === -1) {
        return { success: false, error: "Usuario no encontrado." };
      }

      // Validar colisión de DNI con otro usuario
      const colisionDni = usuarios.find((u, i) => i !== idx && String(u.dni || "").trim() === d);
      if (colisionDni) {
        return {
          success: false,
          error: `El DNI ${d} ya pertenece a otro usuario registrado (${colisionDni.nombre || colisionDni.username}).`
        };
      }

      const userTarget = usuarios[idx];
      const dniAnterior = userTarget.dni;
      const genLimpio = String(genero || "").trim().toLowerCase();
      const esFem = genLimpio === "femenino" || genLimpio === "dra." || genLimpio === "dra";
      let prefijo = esFem ? "Dra." : "Dr.";
      const rolRaw = String(role || rol || userTarget.role || "residente").trim().toLowerCase();
      const rolFinal = (rolRaw === "admin" || rolRaw === "asistente") ? rolRaw : "residente";
      if (rolFinal === "asistente" && (genLimpio === "ninguno" || genLimpio === "sin_prefijo" || !genero)) {
        prefijo = "";
      }
      const generoAsignado = esFem ? "Femenino" : "Masculino";

      userTarget.genero = generoAsignado;
      userTarget.prefijo = prefijo;
      userTarget.nombres = nom;
      userTarget.apellidos = ape;
      userTarget.nombre = prefijo ? `${prefijo} ${nom} ${ape}` : `${nom} ${ape}`;
      userTarget.dni = d;
      userTarget.cmp = c;
      if (r !== undefined) userTarget.rne = r;

      // Actualización de rol si aplica (protegiendo jefatura maestra)
      if (rol !== undefined || role !== undefined) {
        if (userTarget.username.toLowerCase() !== "admin") {
          userTarget.role = rolFinal;
          if (rolFinal === "admin") {
            userTarget.cargo = car || "Administrador CIAT";
            userTarget.permisos = { ...PERMISOS_DEFAULT_ADMIN };
            userTarget.herramientas = { ...PERMISOS_DEFAULT_ADMIN };
            userTarget.tipo_residente = "";
          } else if (rolFinal === "asistente") {
            userTarget.cargo = car || "Asistente CIAT";
            userTarget.permisos = { ...PERMISOS_DEFAULT_ASISTENTE };
            userTarget.herramientas = { ...PERMISOS_DEFAULT_ASISTENTE };
            userTarget.tipo_residente = "";
          } else {
            userTarget.cargo = car || "Médico Residente CIAT";
            if (!userTarget.permisos) {
              userTarget.permisos = { ...PERMISOS_DEFAULT_RESIDENTE };
              userTarget.herramientas = { ...PERMISOS_DEFAULT_RESIDENTE };
            }
          }
        }
      } else if (car) {
        userTarget.cargo = car;
      }

      // Si la clave provisional coincidía con el DNI anterior y no se había cambiado aún
      if (userTarget.debe_cambiar_password && userTarget.password === dniAnterior) {
        userTarget.password = d;
      }

      // Actualizar tipo de residente si aplica
      if (userTarget.role === "residente" && tipo_residente) {
        userTarget.tipo_residente = tipo_residente;
      } else if (userTarget.role !== "residente") {
        userTarget.tipo_residente = "";
      }

      userTarget.fecha_modificacion = new Date().toISOString();
      this.guardarUsuarios(usuarios);

      // Sincronizar hacia el catálogo HNCH_TOX_MEDICOS_EVALUADORES
      try {
        let listaMed = obtenerMedicosCatalogo();
        let medEncontrado = listaMed.find(m => {
          if (userTarget.id_medico && m.id === userTarget.id_medico) return true;
          if (m.dni && (String(m.dni).trim() === d || String(m.dni).trim() === String(dniAnterior).trim())) return true;
          if (c && m.cmp && m.cmp === c) return true;
          const mNomLimpio = limpiarCadena(m.nombreCompleto || `${m.nombres || ''} ${m.apellidos || ''}`);
          const nomLimpioTarget = limpiarCadena(`${nom} ${ape}`);
          return mNomLimpio && mNomLimpio === nomLimpioTarget;
        });

        if (medEncontrado) {
          medEncontrado.genero = generoAsignado;
          medEncontrado.prefijo = prefijo;
          medEncontrado.nombres = nom;
          medEncontrado.apellidos = ape;
          medEncontrado.nombreCompleto = `${prefijo} ${nom} ${ape}`;
          medEncontrado.dni = d;
          medEncontrado.cmp = c;
          if (r !== undefined) medEncontrado.rne = r;
          if (car) medEncontrado.cargo = car;
          guardarMedicosCatalogo(listaMed);
        }
      } catch (errMed) {
        console.warn("No se pudo actualizar catálogo de evaluadores tras edición:", errMed);
      }

      // Sincronizar sesión activa si es el usuario logueado
      const sesionActual = this.obtenerSesionActual();
      if (sesionActual && String(sesionActual.username || "").toLowerCase() === uLimpio) {
        this.establecerSesionActiva(userTarget);
      }

      return {
        success: true,
        user: userTarget,
        mensaje: `Datos del profesional "${userTarget.nombre}" actualizados exitosamente.`
      };
    },

    /**
     * Alias para actualizarDatosMedico
     */
    modificarDatosMedico: function (username, datos) {
      return this.actualizarDatosMedico(username, datos);
    },

    /**
     * Actualiza los permisos y herramientas del usuario
     */
    actualizarHerramientas: function (username, herramientas) {
      const uLimpio = String(username || "").trim().toLowerCase();
      const usuarios = this.obtenerUsuarios();
      const idx = usuarios.findIndex(u => String(u.username || "").toLowerCase() === uLimpio);

      if (idx === -1) {
        return { success: false, error: "Usuario no encontrado." };
      }

      const target = usuarios[idx];
      target.permisos = {
        ...(target.permisos || {}),
        ...herramientas
      };
      target.herramientas = {
        ...(target.herramientas || {}),
        ...herramientas
      };
      normalizarPermisosUsuario(target);

      this.guardarUsuarios(usuarios);

      // Sincronizar sesión activa si es el usuario actual
      const sesionActual = this.obtenerSesionActual();
      if (sesionActual && String(sesionActual.username || "").toLowerCase() === uLimpio) {
        this.establecerSesionActiva(target);
      }

      return { success: true, user: target };
    },

    /**
     * Alias para actualizarHerramientas con la matriz de permisos
     */
    actualizarPermisos: function (username, permisos) {
      return this.actualizarHerramientas(username, permisos);
    },

    /**
     * Cambia el estado de un usuario: "activo" | "inactivo" | "archivado"
     */
    cambiarEstado: function (username, nuevoEstado) {
      const uLimpio = String(username || "").trim().toLowerCase();
      const estadosValidos = ["activo", "inactivo", "archivado"];

      if (!estadosValidos.includes(nuevoEstado)) {
        return { success: false, error: "Estado no válido." };
      }

      const usuarios = this.obtenerUsuarios();
      const idx = usuarios.findIndex(u => String(u.username || "").toLowerCase() === uLimpio);

      if (idx === -1) {
        return { success: false, error: "Usuario no encontrado." };
      }

      if (usuarios[idx].username && usuarios[idx].username.toLowerCase() === "admin" && nuevoEstado !== "activo") {
        return {
          success: false,
          error: "No se puede inactivar ni archivar la cuenta del Administrador Institucional principal."
        };
      }

      const userTarget = usuarios[idx];
      userTarget.estado = nuevoEstado;
      userTarget.fecha_actualizacion_estado = new Date().toISOString();
      this.guardarUsuarios(usuarios);

      // Sincronizar catálogo HNCH_TOX_MEDICOS_EVALUADORES
      try {
        const esActivo = nuevoEstado === "activo";
        const targetNomLimpio = limpiarCadena(userTarget.nombre);
        const targetDni = userTarget.dni ? String(userTarget.dni).trim() : "";
        let medicos = obtenerMedicosCatalogo();
        let huboCambios = false;

        medicos = medicos.map(m => {
          const mNomLimpio = limpiarCadena(m.nombreCompleto || `${m.nombres || ''} ${m.apellidos || ''}`);
          const match =
            (userTarget.id_medico && m.id === userTarget.id_medico) ||
            (targetDni && !targetDni.startsWith("1000000") && m.dni && String(m.dni).trim() === targetDni) ||
            (targetNomLimpio && (mNomLimpio === targetNomLimpio || (targetNomLimpio.includes(limpiarCadena(m.apellidos)) && targetNomLimpio.includes(limpiarCadena(m.nombres)))));

          if (match) {
            huboCambios = true;
            return {
              ...m,
              activo: esActivo
            };
          }
          return m;
        });

        if (huboCambios) {
          guardarMedicosCatalogo(medicos);
        }
      } catch (errMed) {
        console.error("Error al sincronizar estado con catálogo de médicos:", errMed);
      }

      return { success: true, user: userTarget };
    },

    /**
     * Elimina un usuario. Si eliminarCasos === true, borra de la base de datos operativa sus registros.
     * Purga clones, desactiva en catálogo médico y registra en HNCH_AUTH_USUARIOS_ELIMINADOS.
     */
    eliminarUsuario: function (username, eliminarCasos = false) {
      const uLimpio = String(username || "").trim().toLowerCase();
      const usuarios = this.obtenerUsuarios();
      const idx = usuarios.findIndex(u => String(u.username || "").toLowerCase() === uLimpio);

      if (idx === -1) {
        return { success: false, error: "Usuario no encontrado." };
      }

      const userTarget = usuarios[idx];

      if (userTarget.username && userTarget.username.toLowerCase() === "admin") {
        return {
          success: false,
          error: "Por seguridad institucional, no es posible eliminar la cuenta Administrador principal."
        };
      }

      const targetDni = userTarget.dni ? String(userTarget.dni).trim() : "";
      const targetNombre = userTarget.nombre || "";
      const targetNomLimpio = limpiarCadena(targetNombre).toLowerCase();
      const targetIdMedico = userTarget.id_medico || null;

      // 1. Marcar activo: false al profesional en el catálogo de médicos (HNCH_TOX_MEDICOS_EVALUADORES)
      try {
        let medicos = obtenerMedicosCatalogo();
        let huboCambioMed = false;

        medicos = medicos.map(m => {
          const mNomLimpio = limpiarCadena(m.nombreCompleto || `${m.nombres || ''} ${m.apellidos || ''}`).toLowerCase();
          const matchMedico =
            (targetIdMedico && m.id === targetIdMedico) ||
            (targetDni && !targetDni.startsWith("1000000") && m.dni && String(m.dni).trim() === targetDni) ||
            (targetNomLimpio && (mNomLimpio === targetNomLimpio || (targetNomLimpio.includes(limpiarCadena(m.apellidos || "").toLowerCase()) && targetNomLimpio.includes(limpiarCadena(m.nombres || "").toLowerCase()))));

          if (matchMedico) {
            huboCambioMed = true;
            return { ...m, activo: false };
          }
          return m;
        });

        if (huboCambioMed) {
          guardarMedicosCatalogo(medicos);
        }
      } catch (errMed) {
        console.error("Error al actualizar médico en catálogo al eliminar:", errMed);
      }

      // 2. Registrar en HNCH_AUTH_USUARIOS_ELIMINADOS
      try {
        const excluidos = obtenerExcluidos();
        const yaExcluido = excluidos.some(e =>
          (e.username && e.username.toLowerCase() === uLimpio) ||
          (targetDni && targetDni !== "00000000" && !targetDni.startsWith("1000000") && String(e.dni || "").trim() === targetDni) ||
          (targetNomLimpio && e.nomLimpio && String(e.nomLimpio).toLowerCase() === targetNomLimpio) ||
          (targetIdMedico && e.id_medico && e.id_medico === targetIdMedico)
        );

        if (!yaExcluido) {
          excluidos.push({
            username: userTarget.username,
            dni: targetDni,
            nombre: targetNombre,
            nomLimpio: targetNomLimpio,
            id_medico: targetIdMedico,
            fecha: new Date().toISOString()
          });
          guardarExcluidos(excluidos);
        }
      } catch (errExc) {
        console.error("Error al registrar en HNCH_AUTH_USUARIOS_ELIMINADOS:", errExc);
      }

      // 3. Purgar de la lista de usuarios no solo a username, sino a cualquier cuenta clon asociada al mismo DNI o nombre completo
      const usuariosRestantes = usuarios.filter(u => {
        if (u.role === "admin") return true;
        if (String(u.username || "").toLowerCase() === uLimpio) return false;
        if (targetIdMedico && u.id_medico && u.id_medico === targetIdMedico) return false;
        if (targetDni && targetDni !== "00000000" && !targetDni.startsWith("1000000") && String(u.dni || "").trim() === targetDni) return false;
        const uNomLimpio = limpiarCadena(u.nombre || "").toLowerCase();
        if (targetNomLimpio && uNomLimpio && uNomLimpio === targetNomLimpio) return false;
        return true;
      });

      this.guardarUsuarios(usuariosRestantes);

      // 4. Si eliminarCasos === true:
      //    1. Obtener todos los casos mediante MotorAlmacenamiento.obtenerCasos().
      //    2. Identificar casos donde el usuario sea autor o médico evaluador.
      //    3. Eliminar cada caso encontrado invocando MotorAlmacenamiento.eliminarCaso(caso.case_id).
      //    4. Contabilizar cuántos casos fueron eliminados realmente.
      let casosBorrados = 0;
      if (eliminarCasos) {
        try {
          const motor = (typeof MotorAlmacenamiento !== "undefined" && MotorAlmacenamiento)
            ? MotorAlmacenamiento
            : (typeof global !== "undefined" && global.MotorAlmacenamiento ? global.MotorAlmacenamiento : (typeof window !== "undefined" && window.MotorAlmacenamiento ? window.MotorAlmacenamiento : null));

          if (motor && typeof motor.obtenerCasos === "function" && typeof motor.eliminarCaso === "function") {
            const todosCasos = motor.obtenerCasos();
            todosCasos.forEach(c => {
              const uReg = String(c.usuario_registro || c.registrado_por || c.creado_por || c.usuario_creador || "").trim().toLowerCase();
              const cDni = String(c.dni_usuario || c.medico_dni || "").trim();
              const medEval = String(c.medico_evaluador || c.medico_consultor_ciat || "").trim();
              const medUnidad = String(c.medico_unidad_evaluador || "").trim();
              const medEvalLimpio = limpiarCadena(medEval).toLowerCase();
              const medUnidadLimpio = limpiarCadena(medUnidad).toLowerCase();

              const matchUser = uReg && (uReg === uLimpio || uReg === String(userTarget.username || "").toLowerCase());
              const matchDni = targetDni && targetDni !== "00000000" && !targetDni.startsWith("1000000") && cDni && cDni === targetDni;
              const matchNombre = targetNomLimpio && (
                (medEvalLimpio && (medEvalLimpio === targetNomLimpio || medEvalLimpio.includes(targetNomLimpio) || targetNomLimpio.includes(medEvalLimpio))) ||
                (medUnidadLimpio && (medUnidadLimpio === targetNomLimpio || medUnidadLimpio.includes(targetNomLimpio) || targetNomLimpio.includes(medUnidadLimpio)))
              );

              if (matchUser || matchDni || matchNombre) {
                const idCaso = c.case_id || c.id;
                if (idCaso) {
                  const borradoOk = motor.eliminarCaso(idCaso);
                  if (borradoOk) {
                    casosBorrados++;
                  }
                }
              }
            });
          } else {
            // Respaldo de seguridad en localStorage si MotorAlmacenamiento no estuviese cargado en la misma página
            const rawCasos = localStorage.getItem(CASES_STORAGE_KEY);
            const DELETED_KEY = "HNCH_TOX_CASOS_ELIMINADOS";
            if (rawCasos) {
              const casos = JSON.parse(rawCasos);
              if (Array.isArray(casos)) {
                let rawDel = [];
                try { rawDel = JSON.parse(localStorage.getItem(DELETED_KEY) || "[]"); } catch {}
                const setEliminados = new Set(Array.isArray(rawDel) ? rawDel.map(String) : []);

                const restantes = [];
                casos.forEach(c => {
                  const uReg = String(c.usuario_registro || c.registrado_por || c.creado_por || c.usuario_creador || "").trim().toLowerCase();
                  const cDni = String(c.dni_usuario || c.medico_dni || "").trim();
                  const medEval = String(c.medico_evaluador || c.medico_consultor_ciat || "").trim();
                  const medUnidad = String(c.medico_unidad_evaluador || "").trim();
                  const medEvalLimpio = limpiarCadena(medEval).toLowerCase();
                  const medUnidadLimpio = limpiarCadena(medUnidad).toLowerCase();

                  const matchUser = uReg && (uReg === uLimpio || uReg === String(userTarget.username || "").toLowerCase());
                  const matchDni = targetDni && targetDni !== "00000000" && !targetDni.startsWith("1000000") && cDni && cDni === targetDni;
                  const matchNombre = targetNomLimpio && (
                    (medEvalLimpio && (medEvalLimpio === targetNomLimpio || medEvalLimpio.includes(targetNomLimpio) || targetNomLimpio.includes(medEvalLimpio))) ||
                    (medUnidadLimpio && (medUnidadLimpio === targetNomLimpio || medUnidadLimpio.includes(targetNomLimpio) || targetNomLimpio.includes(medUnidadLimpio)))
                  );

                  if (matchUser || matchDni || matchNombre) {
                    casosBorrados++;
                    if (c.case_id) setEliminados.add(String(c.case_id).trim());
                    if (c.id) setEliminados.add(String(c.id).trim());
                  } else {
                    restantes.push(c);
                  }
                });

                localStorage.setItem(CASES_STORAGE_KEY, JSON.stringify(restantes));
                localStorage.setItem(DELETED_KEY, JSON.stringify(Array.from(setEliminados)));
              }
            }
          }
        } catch (errCasos) {
          console.error("Error al purgar casos asociados al usuario:", errCasos);
        }
      }

      return {
        success: true,
        casosBorrados,
        mensaje: `Usuario "${userTarget.nombre || username}" eliminado correctamente.${eliminarCasos ? ` Se eliminaron definitivamente ${casosBorrados} caso(s) asociado(s).` : " Sus registros clínicos se conservaron en el sistema."}`
      };
    },

    /**
     * Actualiza las credenciales institucionales de la Jefatura / Administrador
     */
    actualizarCredencialesAdmin: function ({ nuevoUsername, nuevoPassword, nombre, cmp, dni }) {
      const usuarios = this.obtenerUsuarios();
      const idx = usuarios.findIndex(u => u.role === "admin");

      if (idx === -1) {
        return { success: false, error: "No se localizó la cuenta del Administrador institucional." };
      }

      const admin = usuarios[idx];
      const uNuevo = String(nuevoUsername || "").trim().toLowerCase();

      // Si cambia de username, verificar colisiones
      if (uNuevo && uNuevo !== admin.username.toLowerCase()) {
        const existe = usuarios.find((u, i) => i !== idx && String(u.username || "").toLowerCase() === uNuevo);
        if (existe) {
          return { success: false, error: `El nombre de usuario "${nuevoUsername}" ya se encuentra en uso.` };
        }
        admin.username = uNuevo;
      }

      if (nuevoPassword && String(nuevoPassword).trim().length >= 4) {
        admin.password = String(nuevoPassword).trim();
      }

      if (nombre && String(nombre).trim()) {
        admin.nombre = String(nombre).trim();
      }

      if (cmp !== undefined) {
        admin.cmp = String(cmp).trim();
      }

      if (dni !== undefined) {
        admin.dni = String(dni).trim();
      }

      admin.fecha_actualizacion = new Date().toISOString();
      this.guardarUsuarios(usuarios);

      // Si el admin está logueado actualmente, actualizar su sesión
      const sesion = this.obtenerSesionActual();
      if (sesion && sesion.role === "admin") {
        this.establecerSesionActiva(admin);
      }

      return { success: true, user: admin };
    },

    /**
     * Helper para verificar si el usuario conectado tiene un permiso específico
     */
    tienePermiso: function (permiso) {
      const sesion = this.obtenerSesionActual();
      if (!sesion) return false;
      if (sesion.role === "admin" || sesion.username === "admin") return true; // El admin institucional tiene acceso automático total
      if (sesion.permisos && typeof sesion.permisos[permiso] !== "undefined") {
        return !!sesion.permisos[permiso];
      }
      if (sesion.herramientas && typeof sesion.herramientas[permiso] !== "undefined") {
        return !!sesion.herramientas[permiso];
      }
      const fallbackDefaults = sesion.role === "asistente" ? PERMISOS_DEFAULT_ASISTENTE : PERMISOS_DEFAULT_RESIDENTE;
      return fallbackDefaults[permiso] !== undefined ? !!fallbackDefaults[permiso] : false;
    },

    /**
     * Función utilitaria para inyectar en la barra superior la información de sesión
     */
    renderizarBarraSesion: function (contenedorId = "barraSesionUsuario") {
      const sesion = this.obtenerSesionActual();
      if (!sesion) return;

      const cont = document.getElementById(contenedorId);
      if (!cont) return;

      const esAdmin = sesion.role === "admin" || sesion.username === "admin";
      const esAsistente = sesion.role === "asistente";
      const roleLabel = esAdmin ? "JEFATURA / ADMIN" : (esAsistente ? "ASISTENTE CIAT" : "MÉDICO RESIDENTE");
      const badgeBg = esAdmin ? '#f59e0b' : (esAsistente ? '#e0f2fe' : '#38bdf8');
      const badgeColor = esAdmin ? '#78350f' : (esAsistente ? '#0369a1' : '#0c4a6e');
      const nombreVisible = esAdmin
        ? "Administrador"
        : (sesion.nombre || sesion.username);

      cont.innerHTML = `
        <div class="user-session-widget" style="display:flex;align-items:center;gap:10px;background:rgba(255,255,255,0.14);border:1px solid rgba(255,255,255,0.28);padding:4px 12px;border-radius:20px;font-size:12px;color:#ffffff;">
          <span style="font-weight:700;display:flex;align-items:center;gap:5px;">
            👤 ${nombreVisible}
          </span>
          <span style="font-size:10px;font-weight:800;background:${badgeBg};color:${badgeColor};padding:2px 6px;border-radius:999px;text-transform:uppercase;">
            ${roleLabel}
          </span>
          <button type="button" id="btnCerrarSesionGlobal" style="background:#ef4444;border:none;color:#ffffff;font-size:11px;font-weight:700;padding:3px 8px;border-radius:4px;cursor:pointer;margin-left:4px;" title="Cerrar sesión institucional">
            ✕ Salir
          </button>
        </div>
      `;

      const btnSalir = document.getElementById("btnCerrarSesionGlobal");
      if (btnSalir) {
        btnSalir.addEventListener("click", () => {
          if (confirm("¿Está seguro de que desea cerrar la sesión actual?")) {
            this.cerrarSesion();
          }
        });
      }
    }
  };

  // Exponer a nivel global
  global.HNCH_Autenticacion = Autenticacion;
  global.Autenticacion = Autenticacion;

})(typeof window !== "undefined" ? window : this);
