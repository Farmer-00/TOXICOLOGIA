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
  const SESSION_STORAGE_KEY = "HNCH_ACTIVE_SESSION";
  const CASES_STORAGE_KEY = "HNCH_TOX_OPERATIONAL_DB";

  // Semilla inicial institucional requerida
  const USUARIO_ADMIN_DEFAULT = {
    id: "usr-admin",
    username: "admin",
    password: "admin",
    role: "admin",
    nombre: "Dr. Moisés Torres / Dra. Ximena",
    nombres: "Moisés / Elvia Ximena",
    apellidos: "Torres / Tapia",
    dni: "00000000",
    cmp: "34120",
    estado: "activo",
    debe_cambiar_password: false,
    herramientas: {
      exportar_excel: true,
      dashboard: true,
      anular_casos: true
    },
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
    const path = window.location.pathname.replace(/\\/g, "/");
    // Si estamos en Compartido/vistas/
    if (path.includes("/compartido/vistas/") || path.includes("/Compartido/vistas/")) {
      return "../../" + recurso;
    }
    // Si estamos en una de las subcarpetas de modalidad
    if (
      path.includes("/interconsulta/") || path.includes("/Interconsulta/") ||
      path.includes("/teleinterconsulta/") || path.includes("/Teleinterconsulta/") ||
      path.includes("/consultorio externo/") || path.includes("/Consultorio Externo/")
    ) {
      return "../" + recurso;
    }
    // En la raíz
    return recurso;
  }

  const Autenticacion = {
    USERS_STORAGE_KEY,
    SESSION_STORAGE_KEY,

    /**
     * Inicializa o recupera el catálogo de usuarios sincronizado con Médicos Evaluadores
     */
    obtenerUsuarios: function () {
      try {
        let usuarios = [];
        const raw = localStorage.getItem(USERS_STORAGE_KEY);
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

        // Sincronizar automáticamente con el catálogo de Médicos Evaluadores CIAT
        usuarios = this.sincronizarColeccionConMedicos(usuarios);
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
        let medicos = [];
        const rawMedicos = localStorage.getItem("HNCH_TOX_MEDICOS_EVALUADORES");
        if (rawMedicos) {
          try { medicos = JSON.parse(rawMedicos); } catch (e) {}
        }

        const MEDICOS_PRED = [
          { id: "MED-001", genero: "Masculino", prefijo: "Dr.", nombres: "Moisés", apellidos: "Torres Maure", nombreCompleto: "Dr. Moisés Torres Maure", cmp: "34120", rne: "18940", cargo: "Director CIAT", activo: true },
          { id: "MED-002", genero: "Femenino", prefijo: "Dra.", nombres: "Elvia Ximena", apellidos: "Tapia Ibañez", nombreCompleto: "Dra. Elvia Ximena Tapia Ibañez", cmp: "", cargo: "Médico Evaluador CIAT", activo: true },
          { id: "MED-003", genero: "Masculino", prefijo: "Dr.", nombres: "Joel", apellidos: "Llerena Flores", nombreCompleto: "Dr. Joel Llerena Flores", cmp: "", cargo: "Médico Evaluador CIAT", activo: true },
          { id: "MED-004", genero: "Masculino", prefijo: "Dr.", nombres: "Igor Lludbick Thomas", apellidos: "Vega Cornejo", nombreCompleto: "Dr. Igor Lludbick Thomas Vega Cornejo", cmp: "", cargo: "Médico Evaluador CIAT", activo: true },
          { id: "MED-005", genero: "Masculino", prefijo: "Dr.", nombres: "David Roman", apellidos: "Espinoza Colonia", nombreCompleto: "Dr. David Roman Espinoza Colonia", cmp: "", cargo: "Médico Evaluador CIAT", activo: true }
        ];

        if (!Array.isArray(medicos) || medicos.length === 0) {
          medicos = MEDICOS_PRED;
          try { localStorage.setItem("HNCH_TOX_MEDICOS_EVALUADORES", JSON.stringify(medicos)); } catch (e) {}
        }

        let huboCambios = false;

        medicos.forEach((med, idx) => {
          const primNom = String(med.nombres || "").trim();
          const primApe = String(med.apellidos || "").trim();
          const nomComp = String(med.nombreCompleto || `${med.prefijo || 'Dr(a).'} ${primNom} ${primApe}`).trim();
          const nomLimpio = limpiarCadena(nomComp);

          // Si es Dr. Moisés Torres o Dra. Ximena Tapia, vincular con la cuenta admin maestra
          if (nomLimpio.includes("moises") || nomLimpio.includes("torres maure") || (nomLimpio.includes("ximena") && nomLimpio.includes("tapia"))) {
            const adminIdx = usuarios.findIndex(u => u.role === "admin");
            if (adminIdx !== -1) {
              if (med.cmp && !usuarios[adminIdx].cmp) {
                usuarios[adminIdx].cmp = med.cmp;
                huboCambios = true;
              }
            }
            return;
          }

          // Verificar si ya existe este médico en la nómina de usuarios
          const yaExiste = usuarios.some(u => {
            if (u.id_medico && u.id_medico === med.id) return true;
            const uNomLimpio = limpiarCadena(u.nombre);
            if (uNomLimpio && (uNomLimpio === nomLimpio || (primApe && uNomLimpio.includes(limpiarCadena(primApe)) && primNom && uNomLimpio.includes(limpiarCadena(primNom.split(" ")[0]))))) {
              return true;
            }
            return false;
          });

          if (!yaExiste) {
            // Generar usuario con credenciales iniciales para el médico evaluador
            const firstTokenNom = primNom.split(" ")[0] || "medico";
            const firstTokenApe = primApe.split(" ")[0] || `evaluador${idx + 1}`;
            const usernameGenerado = this.generarUsernameResidente(firstTokenNom, firstTokenApe);
            const dniAsignado = med.dni ? String(med.dni).trim() : `1000000${idx + 1}`;

            const nuevoUsuario = {
              id: med.id ? `usr-${med.id}` : ("usr-" + Date.now() + "-" + Math.floor(1000 + Math.random() * 9000)),
              id_medico: med.id || null,
              username: usernameGenerado,
              password: dniAsignado, // Contraseña provisional = DNI
              role: "residente",
              nombre: nomComp || `Dr(a). ${primNom} ${primApe}`,
              nombres: primNom,
              apellidos: primApe,
              dni: dniAsignado,
              cmp: med.cmp || "",
              rne: med.rne || "",
              cargo: med.cargo || "Médico Evaluador CIAT",
              estado: med.activo === false ? "inactivo" : "activo",
              debe_cambiar_password: true,
              herramientas: {
                exportar_excel: true,
                dashboard: true,
                anular_casos: false
              },
              fecha_creacion: new Date().toISOString()
            };

            usuarios.push(nuevoUsuario);
            huboCambios = true;
          }
        });

        if (huboCambios) {
          localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(usuarios));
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
        localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(usuarios));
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
        return JSON.parse(raw);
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
      const encontrado = usuarios.find(u => String(u.username || "").toLowerCase() === uLimpio);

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
    generarUsernameResidente: function (nombres, apellidos, excludeUserId = null) {
      const primNom = limpiarCadena(nombres).split(" ").filter(Boolean)[0] || "u";
      const primApe = limpiarCadena(apellidos).split(" ").filter(Boolean)[0] || "residente";

      const inicial = primNom.charAt(0);
      const base = (inicial + primApe).replace(/[^a-z0-9]/g, "");

      const usuarios = this.obtenerUsuarios();
      const existentes = new Set(
        usuarios
          .filter(u => !excludeUserId || u.id !== excludeUserId)
          .map(u => String(u.username || "").toLowerCase())
      );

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
     * Crea un nuevo usuario residente médico
     */
    crearUsuarioResidente: function ({ nombres, apellidos, dni, cmp }) {
      const nom = String(nombres || "").trim();
      const ape = String(apellidos || "").trim();
      const d = String(dni || "").trim();
      const c = String(cmp || "").trim();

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

      // Verificar si el DNI ya está registrado
      const dniExistente = usuarios.find(u => u.dni === d);
      if (dniExistente) {
        return {
          success: false,
          error: `Ya existe un usuario registrado con el DNI ${d} (${dniExistente.nombre || dniExistente.username}).`
        };
      }

      const usernameGenerado = this.generarUsernameResidente(nom, ape);

      const nuevoResidente = {
        id: "usr-" + Date.now() + "-" + Math.floor(1000 + Math.random() * 9000),
        username: usernameGenerado,
        password: d, // La contraseña inicial es su propio DNI
        role: "residente",
        nombre: `Dr(a). ${nom} ${ape}`,
        nombres: nom,
        apellidos: ape,
        dni: d,
        cmp: c,
        estado: "activo",
        debe_cambiar_password: true,
        herramientas: {
          exportar_excel: false,
          dashboard: true,
          anular_casos: false
        },
        fecha_creacion: new Date().toISOString()
      };

      usuarios.push(nuevoResidente);
      this.guardarUsuarios(usuarios);

      // Sincronizar automáticamente hacia el catálogo de Médicos Evaluadores
      try {
        const rawMed = localStorage.getItem("HNCH_TOX_MEDICOS_EVALUADORES");
        let listaMed = rawMed ? JSON.parse(rawMed) : [];
        if (Array.isArray(listaMed)) {
          const yaEnMed = listaMed.some(m =>
            (m.nombres && m.nombres.toLowerCase() === nom.toLowerCase() && m.apellidos && m.apellidos.toLowerCase() === ape.toLowerCase()) ||
            (c && m.cmp && m.cmp === c)
          );
          if (!yaEnMed) {
            listaMed.push({
              id: "MED-" + Date.now().toString().slice(-4),
              genero: "Masculino",
              prefijo: "Dr(a).",
              nombres: nom,
              apellidos: ape,
              nombreCompleto: `Dr(a). ${nom} ${ape}`,
              cmp: c || "",
              rne: "",
              cargo: "Médico Residente CIAT",
              activo: true
            });
            localStorage.setItem("HNCH_TOX_MEDICOS_EVALUADORES", JSON.stringify(listaMed));
          }
        }
      } catch (errMed) {
        console.warn("No se pudo agregar nuevo residente al catálogo de evaluadores:", errMed);
      }

      return {
        success: true,
        user: nuevoResidente,
        mensaje: `Usuario residente "${usernameGenerado}" creado exitosamente. Contraseña inicial: ${d}.`
      };
    },

    /**
     * Actualiza los permisos de herramientas del usuario
     */
    actualizarHerramientas: function (username, herramientas) {
      const uLimpio = String(username || "").trim().toLowerCase();
      const usuarios = this.obtenerUsuarios();
      const idx = usuarios.findIndex(u => String(u.username || "").toLowerCase() === uLimpio);

      if (idx === -1) {
        return { success: false, error: "Usuario no encontrado." };
      }

      usuarios[idx].herramientas = {
        ...usuarios[idx].herramientas,
        ...herramientas
      };

      this.guardarUsuarios(usuarios);

      // Sincronizar sesión activa si es el usuario actual
      const sesionActual = this.obtenerSesionActual();
      if (sesionActual && String(sesionActual.username || "").toLowerCase() === uLimpio) {
        this.establecerSesionActiva(usuarios[idx]);
      }

      return { success: true, user: usuarios[idx] };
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

      if (usuarios[idx].role === "admin" && nuevoEstado !== "activo") {
        return {
          success: false,
          error: "No se puede inactivar ni archivar la cuenta del Administrador Institucional."
        };
      }

      usuarios[idx].estado = nuevoEstado;
      usuarios[idx].fecha_actualizacion_estado = new Date().toISOString();

      this.guardarUsuarios(usuarios);

      return { success: true, user: usuarios[idx] };
    },

    /**
     * Elimina un usuario. Si eliminarCasos === true, borra de la base de datos operativa sus registros
     */
    eliminarUsuario: function (username, eliminarCasos = false) {
      const uLimpio = String(username || "").trim().toLowerCase();
      const usuarios = this.obtenerUsuarios();
      const idx = usuarios.findIndex(u => String(u.username || "").toLowerCase() === uLimpio);

      if (idx === -1) {
        return { success: false, error: "Usuario no encontrado." };
      }

      const userTarget = usuarios[idx];

      if (userTarget.role === "admin") {
        return {
          success: false,
          error: "Por seguridad institucional, no es posible eliminar la cuenta Administrador."
        };
      }

      // Si se solicitó eliminar también sus casos clínicos
      let casosBorrados = 0;
      if (eliminarCasos) {
        try {
          const rawCasos = localStorage.getItem(CASES_STORAGE_KEY);
          if (rawCasos) {
            const casos = JSON.parse(rawCasos);
            if (Array.isArray(casos)) {
              const inicialCount = casos.length;
              const filtrados = casos.filter(c => {
                const autorMatch =
                  String(c.usuario_registro || "").toLowerCase() === uLimpio ||
                  String(c.registrado_por || "").toLowerCase() === uLimpio ||
                  String(c.creado_por || "").toLowerCase() === uLimpio ||
                  String(c.usuario_creador || "").toLowerCase() === uLimpio ||
                  (userTarget.dni && String(c.dni_usuario || "") === userTarget.dni) ||
                  (userTarget.dni && String(c.medico_dni || "") === userTarget.dni) ||
                  (userTarget.nombre && String(c.medico_unidad_evaluador || "").toLowerCase() === userTarget.nombre.toLowerCase()) ||
                  (userTarget.nombre && String(c.medico_evaluador || "").toLowerCase() === userTarget.nombre.toLowerCase());
                return !autorMatch;
              });

              casosBorrados = inicialCount - filtrados.length;
              localStorage.setItem(CASES_STORAGE_KEY, JSON.stringify(filtrados));
            }
          }
        } catch (errCasos) {
          console.error("Error al purgar casos asociados al usuario:", errCasos);
        }
      }

      // Eliminar de la lista de usuarios
      usuarios.splice(idx, 1);
      this.guardarUsuarios(usuarios);

      return {
        success: true,
        casosBorrados,
        mensaje: `Usuario "${username}" eliminado correctamente.${eliminarCasos ? ` Se depuraron ${casosBorrados} casos asociados.` : " Los casos clínicos permanecen en el historial."}`
      };
    },

    /**
     * Actualiza las credenciales institucionales de la Jefatura (Dr. Moisés Torres / Dra. Ximena)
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
      if (sesion.role === "admin") return true; // El admin tiene todos los permisos
      return !!(sesion.herramientas && sesion.herramientas[permiso]);
    },

    /**
     * Función utilitaria para inyectar en la barra superior la información de sesión
     */
    renderizarBarraSesion: function (contenedorId = "barraSesionUsuario") {
      const sesion = this.obtenerSesionActual();
      if (!sesion) return;

      const cont = document.getElementById(contenedorId);
      if (!cont) return;

      const badgeRoleClass = sesion.role === "admin" ? "badge-admin" : "badge-residente";
      const roleLabel = sesion.role === "admin" ? "JEFATURA / ADMIN" : "MÉDICO RESIDENTE";

      cont.innerHTML = `
        <div class="user-session-widget" style="display:flex;align-items:center;gap:10px;background:rgba(255,255,255,0.14);border:1px solid rgba(255,255,255,0.28);padding:4px 12px;border-radius:20px;font-size:12px;color:#ffffff;">
          <span style="font-weight:700;display:flex;align-items:center;gap:5px;">
            👤 ${sesion.nombre || sesion.username}
          </span>
          <span style="font-size:10px;font-weight:800;background:${sesion.role === 'admin' ? '#f59e0b' : '#38bdf8'};color:${sesion.role === 'admin' ? '#78350f' : '#0c4a6e'};padding:2px 6px;border-radius:999px;text-transform:uppercase;">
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
