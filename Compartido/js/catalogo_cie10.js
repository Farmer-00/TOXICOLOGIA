/**
 * SISTEMA V2.0 DE TOXICOVIGILANCIA — HOSPITAL NACIONAL CAYETANO HEREDIA (HNCH)
 * CENTRO DE INFORMACIÓN Y ASISTENCIA TOXICOLÓGICA (CIAT)
 * 
 * ARCHIVO COMPARTIDO: js/catalogo_cie10.js
 * Catálogo toxicológico validado de 76 diagnósticos CIE-10 y motor de búsqueda predictiva.
 * Codificación: UTF-8
 */

(function (global) {
  "use strict";

  const CATALOGO_CIE10_DATOS = [
    { code: "E87.2", title: "Acidosis", keywords: "acidosis metabolica trastorno acido base respiratoria", categoria: "Complicaciones metabólicas" },
    { code: "G92", title: "Encefalopatía tóxica", keywords: "encefalopatia toxica alteracion neurologica estupor", categoria: "Complicaciones neurológicas" },
    { code: "J96.0", title: "Insuficiencia respiratoria aguda", keywords: "falla respiratoria aguda hipoxemia distres", categoria: "Complicaciones respiratorias" },
    { code: "N17.9", title: "Insuficiencia renal aguda, no especificada", keywords: "lesion renal aguda ira anuria oliguria", categoria: "Complicaciones renales" },
    { code: "R40.2", title: "Coma, no especificado", keywords: "coma perdida conciencia gcs glasgow bajo", categoria: "Complicaciones neurológicas" },
    { code: "R56.8", title: "Otras convulsiones y las no especificadas", keywords: "convulsiones crisis convulsiva estatus epileptico", categoria: "Complicaciones neurológicas" },
    { code: "T36.0", title: "Envenenamiento por penicilinas", keywords: "antibioticos penicilina amoxicilina ampicilina", categoria: "Medicamentos" },
    { code: "T37.1", title: "Envenenamiento por drogas antimicobacterianas", keywords: "isoniazida rifampicina antituberculosos pirazinamida", categoria: "Medicamentos" },
    { code: "T39.0", title: "Envenenamiento por salicilatos", keywords: "aspirina acido acetilsalicilico salicilismo alcalosis", categoria: "Medicamentos" },
    { code: "T39.1", title: "Envenenamiento por derivados del 4-aminofenol", keywords: "paracetamol acetaminofen hepatotoxicidad nac n-acetilcisteina", categoria: "Medicamentos" },
    { code: "T40.0", title: "Envenenamiento por opio", keywords: "opio adormidera", categoria: "Drogas y Opioides" },
    { code: "T40.1", title: "Envenenamiento por heroína", keywords: "heroina sobredosis naloxona", categoria: "Drogas y Opioides" },
    { code: "T40.2", title: "Envenenamiento por otros opioides", keywords: "morfina codeina oxicodona opioides depresion respiratoria", categoria: "Drogas y Opioides" },
    { code: "T40.4", title: "Envenenamiento por otros narcóticos sintéticos", keywords: "fentanilo tramadol metadona narcoticos naloxona sinteticos", categoria: "Drogas y Opioides" },
    { code: "T42.0", title: "Envenenamiento por derivados de la hidantoína", keywords: "fenitoina difenilhidantoina ataxia nistagmo arritmia", categoria: "Medicamentos" },
    { code: "T42.1", title: "Envenenamiento por iminostilbenos", keywords: "carbamazepina tegretol somnolencia ataxia", categoria: "Medicamentos" },
    { code: "T42.2", title: "Envenenamiento por succinimidas y oxazolidindionas", keywords: "antiepilepticos etosuximida", categoria: "Medicamentos" },
    { code: "T42.4", title: "Envenenamiento por benzodiacepinas", keywords: "clonazepam diazepam alprazolam midazolam flumazenil sedacion", categoria: "Medicamentos" },
    { code: "T42.6", title: "Envenenamiento por otros antiepilépticos y sedantes-hipnóticos", keywords: "fenobarbital zolpidem barbituricos pregabalina gabapentina sedantes", categoria: "Medicamentos" },
    { code: "T43.0", title: "Envenenamiento por antidepresivos tricíclicos y tetracíclicos", keywords: "amitriptilina imipramina clomipramina tridil qrs ancho arritmia", categoria: "Medicamentos" },
    { code: "T43.2", title: "Envenenamiento por otros antidepresivos y los no especificados", keywords: "sertralina fluoxetina venlafaxina escitalopram sindrome serotoninergico isrs", categoria: "Medicamentos" },
    { code: "T43.5", title: "Envenenamiento por otros antipsicóticos y neurolépticos y los no especificados", keywords: "haloperidol quetiapina risperidona olanzapina distonia extrapiramidal", categoria: "Medicamentos" },
    { code: "T44.3", title: "Envenenamiento por otros parasimpaticolíticos y espasmolíticos", keywords: "anticolinergicos biperideno atropina escopolamina midriasis sequedad", categoria: "Medicamentos" },
    { code: "T44.7", title: "Envenenamiento por antagonistas de receptores beta-adrenérgicos", keywords: "betabloqueadores propranolol atenolol bisoprolol bradicardia glucagon", categoria: "Medicamentos" },
    { code: "T46.0", title: "Envenenamiento por glucósidos estimulantes cardíacos y drogas similares", keywords: "digoxina digitalicos cubeta arritmia hiperpotasemia", categoria: "Medicamentos" },
    { code: "T46.1", title: "Envenenamiento por bloqueadores de los canales del calcio", keywords: "verapamilo diltiazem amlodipino nifedipino calcioantagonistas shock", categoria: "Medicamentos" },
    { code: "T46.2", title: "Envenenamiento por otras drogas antidislítmicas", keywords: "amiodarona antiarritmicos lidocaina flecainida", categoria: "Medicamentos" },
    { code: "T46.4", title: "Envenenamiento por inhibidores de la enzima convertidora de angiotensina", keywords: "enalapril captopril lisinopril ieca hipotension angioedema", categoria: "Medicamentos" },
    { code: "T50.9", title: "Envenenamiento por otras drogas, medicamentos y sustancias biológicas, y los no especificados", keywords: "medicamento no especificado farmaco polifarmacia", categoria: "Medicamentos" },
    { code: "T51.0", title: "Efecto tóxico del etanol", keywords: "etanol alcohol etilico embriaguez intoxicacion etilica", categoria: "Alcoholes y Glicoles" },
    { code: "T51.1", title: "Efecto tóxico del metanol", keywords: "metanol alcohol metilico adulterado ceguera acidosis acido formico", categoria: "Alcoholes y Glicoles" },
    { code: "T51.2", title: "Efecto tóxico del 2-propanol", keywords: "isopropanol alcohol isopropilico cetonemia sin acidosis", categoria: "Alcoholes y Glicoles" },
    { code: "T51.3", title: "Efecto tóxico del aceite de fusel", keywords: "alcoholes superiores fermentacion impura", categoria: "Alcoholes y Glicoles" },
    { code: "T52.3", title: "Efecto tóxico de glicoles", keywords: "etilenglicol dietilenglicol propilenglicol anticongelante cristales oxalato", categoria: "Alcoholes y Glicoles" },
    { code: "T54.0", title: "Efecto tóxico del fenol y sus homólogos", keywords: "fenol creosota corrosivo", categoria: "Cáusticos y Químicos" },
    { code: "T54.2", title: "Efecto tóxico de ácidos corrosivos y sustancias similares", keywords: "acido muriatico acido sulfurico acido clorhidrico caustico ingesta esofagitis", categoria: "Cáusticos y Químicos" },
    { code: "T54.3", title: "Efecto tóxico de álcalis corrosivos y sustancias similares", keywords: "soda caustica hidroxido de sodio potasa caustico lejia cloro", categoria: "Cáusticos y Químicos" },
    { code: "T56.0", title: "Efecto tóxico del plomo y sus compuestos", keywords: "plomo saturnismo plombemia ribete burton anemia basofilo ocupacional", categoria: "Metales pesados" },
    { code: "T56.1", title: "Efecto tóxico del mercurio y sus compuestos", keywords: "mercurio hidrargirismo temblor eretismo mineria amalgama", categoria: "Metales pesados" },
    { code: "T56.3", title: "Efecto tóxico del cadmio y sus compuestos", keywords: "cadmio itai-itai proteinuria nefropatia", categoria: "Metales pesados" },
    { code: "T56.8", title: "Efecto tóxico de otros metales", keywords: "metal pesado talio cromo niquel manganeso", categoria: "Metales pesados" },
    { code: "T57.0", title: "Efecto tóxico del arsénico y sus compuestos", keywords: "arsenico hacre hidroarsenicismo queratodermia mees agua contaminada", categoria: "Metales pesados" },
    { code: "T57.8", title: "Efecto tóxico de otras sustancias inorgánicas especificadas", keywords: "sustancia inorganica fosforo blanco raticida diablillo", categoria: "Metales y Químicos" },
    { code: "T58", title: "Efecto tóxico del monóxido de carbono", keywords: "monoxido carbono co carboxihemoglobina humo brasero calefactor asfixiante", categoria: "Gases e Inhalatorios" },
    { code: "T59.0", title: "Efecto tóxico de óxidos de nitrógeno", keywords: "oxidos nitrogeno humo silo gases toxicos edema pulmonar", categoria: "Gases e Inhalatorios" },
    { code: "T60.0", title: "Efecto tóxico de insecticidas organofosforados y carbamatos", keywords: "organofosforados carbamatos plaguicidas colinergico miosis atropina pralidoxima campeon", categoria: "Plaguicidas" },
    { code: "T60.2", title: "Efecto tóxico de otros insecticidas", keywords: "insecticida piretroide cipermetrina parestesias", categoria: "Plaguicidas" },
    { code: "T60.3", title: "Efecto tóxico de herbicidas y fungicidas", keywords: "paraquat glifosato gramoxone herbicida fungicida fibrosis pulmonar", categoria: "Plaguicidas" },
    { code: "T60.4", title: "Efecto tóxico de rodenticidas", keywords: "rodenticida raticida anticoagulante warfarina brodifacoum campeon inr prolongado vitamina k", categoria: "Plaguicidas" },
    { code: "T61.0", title: "Intoxicación por ciguatera", keywords: "ciguatera pescado toxina marina disestesias reversion termica", categoria: "Biotoxinas y Animales" },
    { code: "T61.2", title: "Otras intoxicaciones por pescados y mariscos", keywords: "mariscos pescado escombroide histamina toxina paralizante", categoria: "Biotoxinas y Animales" },
    { code: "T62.0", title: "Efecto tóxico de hongos ingeridos", keywords: "setas hongos amanita phalloides fallo hepatico muscarina", categoria: "Plantas y Hongos" },
    { code: "T62.2", title: "Efecto tóxico de otras plantas ingeridas", keywords: "plantas toxicas floripondio brugmansia datura ricino estramonio", categoria: "Plantas y Hongos" },
    { code: "T63.0", title: "Efecto tóxico del veneno de serpiente", keywords: "mordedura serpiente ofidismo bothrops jergon cascabel lachesis shushupe colubrido suero antiofidico accidente ofidico", categoria: "Animales ponzoñosos" },
    { code: "T63.1", title: "Efecto tóxico del veneno de otros reptiles", keywords: "reptiles lagartos venenosos", categoria: "Animales ponzoñosos" },
    { code: "T63.2", title: "Efecto tóxico del veneno de escorpión", keywords: "escorpionismo alacran dolor parestesias hadruroides", categoria: "Animales ponzoñosos" },
    { code: "T63.3", title: "Efecto tóxico del veneno de arañas", keywords: "mordedura picadura aracnido arácnido araña loxosceles loxoscelismo cutaneo viscerohemolitico latrodectus latrodectismo viuda negra casera", categoria: "Animales ponzoñosos" },
    { code: "T63.4", title: "Efecto tóxico del veneno de otros artrópodos", keywords: "picadura abeja avispa insecto artropodo himenoptero oruga lonomia escolopendra ciempes anafilaxia", categoria: "Animales ponzoñosos" },
    { code: "T63.6", title: "Efecto tóxico por contacto con animal marino", keywords: "medusa malagua raya animal marino nematocisto", categoria: "Animales ponzoñosos" },
    { code: "T65.9", title: "Efecto tóxico de sustancia no especificada", keywords: "toxico desconocido sustancia no identificada intoxicacion indeterminada", categoria: "Sustancias no especificadas" },
    { code: "X20", title: "Contacto traumático con serpientes y lagartos venenosos", keywords: "causa externa ofidismo accidente ofidico", categoria: "Causas externas" },
    { code: "X21", title: "Contacto traumático con arañas venenosas", keywords: "mordedura picadura aracnido arácnido araña loxosceles accidente loxoscelico causa externa", categoria: "Causas externas" },
    { code: "X22", title: "Contacto traumático con escorpiones", keywords: "causa externa escorpion picadura alacran", categoria: "Causas externas" },
    { code: "X23", title: "Contacto traumático con avispones, avispas y abejas", keywords: "causa externa himenopteros picaduras multiples", categoria: "Causas externas" },
    { code: "X40", title: "Envenenamiento accidental por analgésicos no narcóticos, antipiréticos y antirreumáticos", keywords: "accidental paracetamol salicilatos ninos dosis errada", categoria: "Causas externas - Accidental" },
    { code: "X41", title: "Envenenamiento accidental por antiepilépticos, sedantes-hipnóticos, antiparkinsonianos y psicotrópicos", keywords: "accidental psicofarmacos benzodiacepinas ingestion no intencional", categoria: "Causas externas - Accidental" },
    { code: "X42", title: "Envenenamiento accidental por narcóticos y psicodislépticos", keywords: "accidental opioides drogas sobredosis recreacional", categoria: "Causas externas - Accidental" },
    { code: "X48", title: "Envenenamiento accidental por plaguicidas", keywords: "accidental plaguicidas confusion envase laboral", categoria: "Causas externas - Accidental" },
    { code: "X49", title: "Envenenamiento accidental por otras sustancias químicas y las no especificadas", keywords: "accidental quimico ingestion lejia hidrocarburo", categoria: "Causas externas - Accidental" },
    { code: "X60", title: "Autointoxicación intencional por analgésicos no narcóticos, antipiréticos y antirreumáticos", keywords: "suicida paracetamol salicilatos autolesion intencional", categoria: "Causas externas - Autolesión" },
    { code: "X61", title: "Autointoxicación intencional por antiepilépticos, sedantes-hipnóticos, antiparkinsonianos y psicotrópicos", keywords: "suicida psicofarmacos benzodiacepinas intento suicida", categoria: "Causas externas - Autolesión" },
    { code: "X62", title: "Autointoxicación intencional por narcóticos y psicodislépticos", keywords: "suicida opioides drogas intento autolitico", categoria: "Causas externas - Autolesión" },
    { code: "X68", title: "Autointoxicación intencional por plaguicidas", keywords: "suicida plaguicidas campeon veneno autolesion", categoria: "Causas externas - Autolesión" },
    { code: "X69", title: "Autointoxicación intencional por otras sustancias químicas y las no especificadas", keywords: "suicida sustancia quimica acido lejia caustico intento", categoria: "Causas externas - Autolesión" },
    { code: "Z77.0", title: "Contacto con y exposición a metales tóxicos", keywords: "exposicion ambiental ocupacional metales pesados plomo arsenico mercurio tamizaje", categoria: "Factores de riesgo / Exposición" }
  ];

  /**
   * Normaliza una cadena de texto eliminando tildes y diacríticos para búsqueda insensible
   */
  function normalizar(texto) {
    if (!texto) return "";
    return String(texto)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  }

  const CatalogoCIE10 = {
    /** Lista completa de los 76 diagnósticos toxicológicos */
    LISTA: CATALOGO_CIE10_DATOS,
    TOTAL: CATALOGO_CIE10_DATOS.length,
    FUENTE_OFICIAL: "Catálogo local asistido HNCH - CIAT; validar con CIE-10 MINSA oficial",

    /** Retorna todos los diagnósticos registrados (76 ítems) */
    obtenerTodos: function () {
      return CATALOGO_CIE10_DATOS.map(d => ({
        ...d,
        codigo: d.code,
        nombre: d.title,
        diagnostico: d.title
      }));
    },

    /**
     * Búsqueda predictiva tokenizada sobre código, título y palabras clave
     * Normaliza tildes, mayúsculas y filtra conectores menores
     * @param {string} query Término o código a buscar
     * @param {number} limite Máximo de resultados a devolver (por defecto 15)
     * @returns {Array} Diagnósticos coincidentes ordenados por relevancia
     */
    buscar: function (query, limite = 15) {
      if (!query || typeof query !== "string") return [];
      const termNorm = normalizar(query);
      if (termNorm.length === 0) return [];

      // Conectores que se filtran si la búsqueda tiene más de un término
      const CONECTORES = new Set(["de", "del", "por", "con", "en", "y", "a", "los", "las", "el", "la"]);
      const todosTokens = termNorm.split(/\s+/).filter(Boolean);
      const tokensFiltrados = todosTokens.filter(t => !CONECTORES.has(t));
      const tokens = (tokensFiltrados.length > 0) ? tokensFiltrados : todosTokens;
      const resultados = [];

      for (let i = 0; i < CATALOGO_CIE10_DATOS.length; i++) {
        const item = CATALOGO_CIE10_DATOS[i];
        const codeNorm = normalizar(item.code);
        const titleNorm = normalizar(item.title);
        const keywNorm = normalizar(item.keywords);

        let puntuacion = 0;

        // 1. Coincidencia exacta de código
        if (codeNorm === termNorm) {
          puntuacion += 100;
        } else if (codeNorm.startsWith(termNorm)) {
          puntuacion += 60;
        } else if (codeNorm.includes(termNorm)) {
          puntuacion += 40;
        }

        // 2. Coincidencia de frase completa en título o keywords
        if (titleNorm.startsWith(termNorm)) {
          puntuacion += 50;
        } else if (titleNorm.includes(termNorm)) {
          puntuacion += 35;
        }
        if (keywNorm.includes(termNorm)) {
          puntuacion += 30;
        }

        // 3. Verificación de tokens múltiples
        let todosTokensCoinciden = true;
        let coincidenciasTokens = 0;
        for (let t = 0; t < tokens.length; t++) {
          const tok = tokens[t];
          let tokenEncontrado = false;
          if (codeNorm.includes(tok)) {
            puntuacion += 25;
            tokenEncontrado = true;
          }
          if (titleNorm.includes(tok)) {
            puntuacion += 20;
            tokenEncontrado = true;
          }
          if (keywNorm.includes(tok)) {
            puntuacion += 15;
            tokenEncontrado = true;
          }

          if (tokenEncontrado) {
            coincidenciasTokens++;
          } else {
            todosTokensCoinciden = false;
          }
        }

        // Prioridad clínica: Efectos tóxicos directos (T63.x) sobre códigos de causa externa (X)
        if (item.code.startsWith("T63")) {
          puntuacion += 10;
        }

        if (todosTokensCoinciden && puntuacion > 0) {
          resultados.push({ ...item, _puntuacion: puntuacion });
        }
      }

      // Ordenar por relevancia descendente
      resultados.sort((a, b) => b._puntuacion - a._puntuacion);

      return resultados.slice(0, limite).map(item => {
        const { _puntuacion, ...dx } = item;
        return {
          ...dx,
          codigo: dx.code,
          nombre: dx.title,
          diagnostico: dx.title
        };
      });
    },

    /**
     * Obtiene un diagnóstico por su código CIE-10 exacto
     */
    obtenerPorCodigo: function (codigo) {
      if (!codigo) return null;
      const codBuscado = String(codigo).trim().toUpperCase();
      return CATALOGO_CIE10_DATOS.find(item => item.code.toUpperCase() === codBuscado) || null;
    },

    /**
     * Retorna todos los diagnósticos registrados
     */
    obtenerTodos: function () {
      return [...CATALOGO_CIE10_DATOS];
    },

    /**
     * Retorna todas las categorías presentes en el catálogo
     */
    obtenerCategorias: function () {
      const cats = new Set(CATALOGO_CIE10_DATOS.map(x => x.categoria));
      return Array.from(cats).sort();
    },

    /**
     * Adjunta un widget predictivo de autocompletado flotante a un input de texto
     * @param {HTMLInputElement|string} inputOrId Elemento input o su ID en el DOM
     * @param {Function} onSelect Callback que recibe el objeto diagnóstico seleccionado {code, title, ...}
     * @param {Object} opciones Opciones adicionales (limite, minCaracteres)
     */
    adjuntarAutocompletado: function (inputOrId, onSelect, opciones = {}) {
      const input = typeof inputOrId === "string" ? document.getElementById(inputOrId) : inputOrId;
      if (!input) return null;

      const limite = opciones.limite || 10;
      const minChars = opciones.minCaracteres || 2;

      // Crear contenedor de dropdown si no existe
      let parent = input.parentElement;
      if (!parent.classList.contains("cie-autocomplete-wrap")) {
        const wrap = document.createElement("div");
        wrap.className = "cie-autocomplete-wrap";
        parent.insertBefore(wrap, input);
        wrap.appendChild(input);
        parent = wrap;
      }

      let dropdown = parent.querySelector(".cie-autocomplete-dropdown");
      if (!dropdown) {
        dropdown = document.createElement("div");
        dropdown.className = "cie-autocomplete-dropdown";
        dropdown.style.display = "none";
        parent.appendChild(dropdown);
      }

      let currentIndex = -1;
      let itemsActuales = [];

      function ocultar() {
        dropdown.style.display = "none";
        dropdown.innerHTML = "";
        currentIndex = -1;
        itemsActuales = [];
      }

      function mostrarResultados(resultados) {
        dropdown.innerHTML = "";
        itemsActuales = resultados;
        currentIndex = -1;

        if (resultados.length === 0) {
          const empty = document.createElement("div");
          empty.className = "cie-autocomplete-item";
          empty.style.color = "#888";
          empty.style.fontStyle = "italic";
          empty.textContent = "No se encontraron diagnósticos toxicológicos";
          dropdown.appendChild(empty);
          dropdown.style.display = "block";
          return;
        }

        resultados.forEach((res, index) => {
          const itemDiv = document.createElement("div");
          itemDiv.className = "cie-autocomplete-item";
          itemDiv.dataset.index = index;

          const codeSpan = document.createElement("span");
          codeSpan.className = "cie-autocomplete-code";
          codeSpan.textContent = res.code;

          const descSpan = document.createElement("span");
          descSpan.className = "cie-autocomplete-desc";
          descSpan.textContent = res.title;

          itemDiv.appendChild(codeSpan);
          itemDiv.appendChild(descSpan);

          itemDiv.addEventListener("mousedown", function (e) {
            e.preventDefault();
            seleccionarItem(res);
          });

          dropdown.appendChild(itemDiv);
        });

        dropdown.style.display = "block";
      }

      function seleccionarItem(dx) {
        input.value = `${dx.code} - ${dx.title}`;
        ocultar();
        if (typeof onSelect === "function") {
          onSelect(dx);
        }
      }

      function highlightIndex(index) {
        const elements = dropdown.querySelectorAll(".cie-autocomplete-item");
        elements.forEach((el, i) => {
          if (i === index) {
            el.classList.add("active");
            el.scrollIntoView({ block: "nearest" });
          } else {
            el.classList.remove("active");
          }
        });
      }

      // Escuchar eventos en el input
      input.addEventListener("input", function () {
        const val = input.value.trim();
        if (val.length < minChars) {
          ocultar();
          return;
        }
        const hits = CatalogoCIE10.buscar(val, limite);
        mostrarResultados(hits);
      });

      input.addEventListener("keydown", function (e) {
        if (dropdown.style.display === "none" || !itemsActuales.length) return;

        if (e.key === "ArrowDown") {
          e.preventDefault();
          currentIndex = (currentIndex + 1) % itemsActuales.length;
          highlightIndex(currentIndex);
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          currentIndex = (currentIndex - 1 + itemsActuales.length) % itemsActuales.length;
          highlightIndex(currentIndex);
        } else if (e.key === "Enter" && currentIndex >= 0) {
          e.preventDefault();
          seleccionarItem(itemsActuales[currentIndex]);
        } else if (e.key === "Escape") {
          ocultar();
        }
      });

      input.addEventListener("blur", function () {
        setTimeout(ocultar, 200);
      });

      return {
        ocultar,
        buscarYMostrar: function (termino) {
          const hits = CatalogoCIE10.buscar(termino, limite);
          mostrarResultados(hits);
        }
      };
    }
  };

  // Exportación Universal
  if (typeof module !== "undefined" && module.exports) {
    module.exports = CatalogoCIE10;
  }
  global.CatalogoCIE10 = CatalogoCIE10;

})(typeof window !== "undefined" ? window : globalThis);
