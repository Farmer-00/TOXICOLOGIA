/**
 * SISTEMA V2.0 DE TOXICOVIGILANCIA — HOSPITAL NACIONAL CAYETANO HEREDIA (HNCH)
 * CENTRO DE INFORMACIÓN Y ASISTENCIA TOXICOLÓGICA (CIAT)
 * 
 * ARCHIVO COMPARTIDO: js/calculadoras_clinicas.js
 * Motores matemáticos clínicos de las escalas PSS, POP, SAD PERSONS e IMC.
 * Codificación: UTF-8
 */

(function (global) {
  "use strict";

  /**
   * Extrae el valor numérico inicial de un string o número
   * Ejemplo: "2 - Moderada" -> 2, 3 -> 3, null -> null
   */
  function parsearPuntaje(valor) {
    if (valor === null || valor === undefined || valor === "") return null;
    if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
    const str = String(valor).trim();
    if (str === "Sí" || str === "Si" || str === "true") return 1;
    if (str === "No" || str === "false") return 0;
    const match = str.match(/^(\d+)/);
    return match ? parseInt(match[1], 10) : null;
  }

  /* ==========================================================================
     1. ESCALA PSS (Poisoning Severity Score)
     Referencia: Persson et al. (EAPCCT/WHO/IPCS)
     ========================================================================== */
  const PSS_SISTEMAS = [
    { id: "gastrointestinal", nombre: "Gastrointestinal", descripcion: "Vómitos, dolor, diarrea, hemorragia digestiva, causticación" },
    { id: "respiratorio", nombre: "Respiratorio", descripcion: "Disnea, broncoespasmo, estridor, hipoxia, edema agudo de pulmón" },
    { id: "nervioso", nombre: "Sistema Nervioso", descripcion: "Somnolencia, estupor, coma, convulsiones, síndrome colinérgico/anticolinérgico" },
    { id: "cardiovascular", nombre: "Cardiovascular", descripcion: "Bradicardia, taquicardia, hipotensión, shock, arritmias, paro" },
    { id: "metabolico", nombre: "Metabólico / Ácido-Base", descripcion: "Acidosis metabólica, anión gap elevado, hipo/hiperglucemia" },
    { id: "hepatico", nombre: "Hepático", descripcion: "Elevación de transaminasas, ictericia, coagulopatía, insuficiencia hepática" },
    { id: "renal", nombre: "Renal", descripcion: "Oliguria, anuria, elevación de creatinina/urea, mioglobinuria" },
    { id: "hematologico", nombre: "Hematológico", descripcion: "Hemólisis, metahemoglobinemia, trombocitopenia, coagulopatía" },
    { id: "muscular", nombre: "Muscular", descripcion: "Fasciculaciones, rigidez, rabdomiólisis, elevación marcada de CPK" },
    { id: "local", nombre: "Local / Cutáneo", descripcion: "Eritema, flictenas, necrosis dérmica, picadura/mordedura local" },
    { id: "ocular", nombre: "Ocular", descripcion: "Miosis, midriasis, dolor ocular, queratoconjuntivitis química" },
    { id: "temperatura", nombre: "Temperatura", descripcion: "Hipotermia (<35°C), hipertermia (>38.5°C), golpe de calor" }
  ];

  const PSS_GRADOS = [
    { grado: 0, etiqueta: "0 - Ninguno", resumen: "Sin signos ni síntomas atribuibles a la intoxicación" },
    { grado: 1, etiqueta: "1 - Leve", resumen: "Signos o síntomas leves, transitorios y autolimitados" },
    { grado: 2, etiqueta: "2 - Moderado", resumen: "Signos o síntomas pronunciados o prolongados que requieren tratamiento" },
    { grado: 3, etiqueta: "3 - Grave", resumen: "Signos o síntomas graves con riesgo vital inminente o secuela severa" },
    { grado: 4, etiqueta: "4 - Fatal", resumen: "Desenlace mortal directamente asociado a la intoxicación" }
  ];

  const PSS_ORIENTACION = [
    "PSS 0 (Ninguno): Sin manifestaciones atribuibles documentadas. Mantener observación y evaluación clínica periódica según dosis, tóxico y cinética.",
    "PSS 1 (Leve): Intoxicación leve. Cuidados de soporte y observación hospitalaria. Reevaluar periódicamente antes de definir destino o alta.",
    "PSS 2 (Moderado): Intoxicación moderada. Requiere vigilancia hospitalaria continua, monitorización de signos vitales y tratamiento sintomático/antídoto específico.",
    "PSS 3 (Grave): Intoxicación grave con riesgo vital. Manejo inmediato en Unidad Crítica (Shock Trauma o UCI), soporte orgánico avanzado y administración de antídoto.",
    "PSS 4 (Fatal): Desenlace letal. Completar registro clínico oficial, notificación epidemiológica y cierre médico-legal."
  ];

  function calcularPSS(componentes) {
    if (!componentes || typeof componentes !== "object") {
      return { puntaje: null, severidad: "No evaluado", descripcion: "Datos insuficientes", esCompleto: false };
    }

    let respondidos = 0;
    let maxPuntaje = null;
    const detalles = [];

    PSS_SISTEMAS.forEach(sis => {
      const valorCrudo = componentes[sis.id];
      const p = parsearPuntaje(valorCrudo);
      if (p !== null && p >= 0 && p <= 4) {
        respondidos++;
        if (maxPuntaje === null || p > maxPuntaje) {
          maxPuntaje = p;
        }
        if (p > 0) {
          detalles.push(`${sis.nombre}: Grado ${p}`);
        }
      }
    });

    const esCompleto = respondidos === PSS_SISTEMAS.length;

    if (maxPuntaje === null) {
      return {
        puntaje: null,
        severidad: "Pendiente",
        descripcion: "Pendiente de completar los 12 sistemas PSS",
        orientacion: "Complete la valoración de los 12 sistemas orgánicos para obtener el cálculo definitivo.",
        respondidos: respondidos,
        total: PSS_SISTEMAS.length,
        esCompleto: false,
        sistemasAfectados: []
      };
    }

    const infoGrado = PSS_GRADOS[maxPuntaje];
    return {
      puntaje: maxPuntaje,
      severidad: infoGrado.etiqueta,
      descripcion: infoGrado.resumen + (esCompleto ? "" : ` (Cálculo parcial: ${respondidos}/12 sistemas evaluados)`),
      orientacion: PSS_ORIENTACION[maxPuntaje] + (esCompleto ? "" : ` Faltan ${PSS_SISTEMAS.length - respondidos} sistemas por consignar.`),
      respondidos: respondidos,
      total: PSS_SISTEMAS.length,
      esCompleto: esCompleto,
      sistemasAfectados: detalles
    };
  }

  /* ==========================================================================
     2. ESCALA POP (Peradeniya Organophosphorus Poisoning Scale)
     Referencia: Senanayake et al.
     ========================================================================== */
  const POP_COMPONENTES = [
    {
      id: "pupilas",
      nombre: "Tamaño Pupilar",
      opciones: [
        { valor: 0, texto: "Normal (> 3 mm)" },
        { valor: 1, texto: "Miosis (2 a 3 mm)" },
        { valor: 2, texto: "Puntiformes (< 2 mm)" }
      ]
    },
    {
      id: "fr",
      nombre: "Frecuencia Respiratoria",
      opciones: [
        { valor: 0, texto: "< 20 rpm" },
        { valor: 1, texto: "≥ 20 rpm" },
        { valor: 2, texto: "≥ 20 rpm con tirajes y/o cianosis central" }
      ]
    },
    {
      id: "fc",
      nombre: "Frecuencia Cardíaca",
      opciones: [
        { valor: 0, texto: "> 60 lpm" },
        { valor: 1, texto: "41 a 60 lpm" },
        { valor: 2, texto: "≤ 40 lpm (bradicardia severa)" }
      ]
    },
    {
      id: "fasciculaciones",
      nombre: "Fasciculaciones Musculares",
      opciones: [
        { valor: 0, texto: "Ausentes" },
        { valor: 1, texto: "Presentes localizadas (cara / extremidades)" },
        { valor: 2, texto: "Generalizadas / continuas" }
      ]
    },
    {
      id: "conciencia",
      nombre: "Nivel de Conciencia",
      opciones: [
        { valor: 0, texto: "Alerta / obedece órdenes" },
        { valor: 1, texto: "Somnoliento / responde a la voz" },
        { valor: 2, texto: "Estupor / responde solo al dolor o coma" }
      ]
    },
    {
      id: "convulsiones",
      nombre: "Crisis Convulsivas",
      opciones: [
        { valor: 0, texto: "Ausentes" },
        { valor: 1, texto: "Presentes" }
      ]
    }
  ];

  function calcularPOP(items) {
    if (!items || typeof items !== "object") {
      return { puntaje: null, severidad: "No evaluado", orientacion: "Sin datos", esCompleto: false };
    }

    let suma = 0;
    let respondidos = 0;

    POP_COMPONENTES.forEach(comp => {
      const val = parsearPuntaje(items[comp.id]);
      if (val !== null && val >= 0) {
        suma += val;
        respondidos++;
      }
    });

    const esCompleto = respondidos === POP_COMPONENTES.length;

    if (respondidos === 0) {
      return {
        puntaje: null,
        severidad: "Pendiente",
        orientacion: "Seleccione los 6 componentes de la escala POP para calcular la severidad.",
        respondidos: 0,
        total: POP_COMPONENTES.length,
        esCompleto: false
      };
    }

    let severidad = "";
    let orientacion = "";

    if (suma <= 3) {
      severidad = "Leve (0–3)";
      orientacion = "POP Leve: Vigilancia clínica estrecha, descontaminación cutánea/gástrica según tiempo, y titulación de atropina según sialorrea/broncorrea.";
    } else if (suma <= 7) {
      severidad = "Moderada (4–7)";
      orientacion = "POP Moderada: Manejo en cama monitorizada, oxigenoterapia, atropinización protocolizada hasta revertir hipersecreción y valorar reactivador de colinesterasa (pralidoxima).";
    } else {
      severidad = "Grave (8–11)";
      orientacion = "POP Grave: Alto riesgo de fallo respiratorio inminente por síndrome muscarínico y nicotínico. Manejo en UCI, asegurar vía aérea invasiva y soporte hemodinámico agresivo.";
    }

    if (!esCompleto) {
      severidad += ` — Parcial (${respondidos}/6)`;
      orientacion += ` Complete los ${POP_COMPONENTES.length - respondidos} componentes pendientes.`;
    }

    return {
      puntaje: suma,
      severidad: severidad,
      orientacion: orientacion,
      respondidos: respondidos,
      total: POP_COMPONENTES.length,
      esCompleto: esCompleto
    };
  }

  /* ==========================================================================
     3. ESCALA SAD PERSONS (Valoración de Factores de Riesgo Suicida)
     Referencia: Patterson et al.
     ========================================================================== */
  const SAD_PERSONS_ITEMS = [
    { id: "sad_sexo", letra: "S", titulo: "Sexo masculino", descripcion: "Género masculino con mayor tasa de letalidad por autointoxicación" },
    { id: "sad_edad", letra: "A", titulo: "Edad de riesgo (<19 o >45 años)", descripcion: "Adolescencia temprana o adultez tardía" },
    { id: "sad_depresion", letra: "D", titulo: "Depresión o trastorno del ánimo", descripcion: "Trastorno afectivo diagnosticado o síntomas depresivos mayores" },
    { id: "sad_intento_previo", letra: "P", titulo: "Intento previo de suicidio", descripcion: "Antecedentes de conductas autolesivas o ingestas medicamentosas previas" },
    { id: "sad_etanol", letra: "E", titulo: "Etanol / abuso de sustancias", descripcion: "Consumo problemático agudo o crónico de alcohol o drogas" },
    { id: "sad_perdida_racionalidad", letra: "R", titulo: "Pérdida del pensamiento racional", descripcion: "Psicosis, ideas delirantes, alucinaciones o juicio gravemente comprometido" },
    { id: "sad_sin_apoyo_social", letra: "S", titulo: "Sin apoyo social", descripcion: "Aislamiento, falta de red familiar o interpersonal de contención" },
    { id: "sad_plan_organizado", letra: "O", titulo: "Plan organizado", descripcion: "Planificación previa, selección letal de tóxico o nota de despedida" },
    { id: "sad_sin_conyuge", letra: "N", titulo: "No cónyuge / pareja estable", descripcion: "Divorciado, viudo, soltero sin acompañamiento significativo" },
    { id: "sad_enfermedad_somatica", letra: "S", titulo: "Enfermedad somática", descripcion: "Enfermedad médica crónica dolorosa, terminal o incapacitante" }
  ];

  function calcularSadPersons(items) {
    if (!items || typeof items !== "object") {
      return { puntaje: null, completitud: "No evaluado", nivelHistorico: "Sin datos", esCompleto: false };
    }

    let suma = 0;
    let respondidos = 0;
    const factoresPresentes = [];
    const banderasRojas = [];

    SAD_PERSONS_ITEMS.forEach(it => {
      const val = items[it.id];
      if (val === "Sí" || val === "Si" || val === true || val === 1 || val === "1") {
        suma += 1;
        respondidos++;
        factoresPresentes.push(it.titulo);

        // Banderas de alerta prioritaria
        if (it.id === "sad_plan_organizado") banderasRojas.push("Plan suicida estructurado");
        if (it.id === "sad_perdida_racionalidad") banderasRojas.push("Pérdida de racionalidad / Psicosis");
        if (it.id === "sad_intento_previo") banderasRojas.push("Intento suicida previo");
        if (it.id === "sad_etanol") banderasRojas.push("Consumo problemático de alcohol o drogas");
      } else if (val === "No" || val === false || val === 0 || val === "0") {
        respondidos++;
      }
    });

    const esCompleto = respondidos === SAD_PERSONS_ITEMS.length;

    let tramoHistorico = "";
    if (suma <= 4) tramoHistorico = "0–4: Tramo histórico bajo (no descarta riesgo clínico)";
    else if (suma <= 6) tramoHistorico = "5–6: Tramo histórico moderado";
    else tramoHistorico = "7–10: Tramo histórico alto (requiere máxima vigilancia)";

    let indicacion = `Puntaje SAD PERSONS: ${suma}/10${esCompleto ? "" : " (Parcial)"}. `;
    indicacion += "ADVERTENCIA: Esta escala no predice de forma aislada la repetición del acto suicida ni define alta médica. Toda autointoxicación intencional requiere evaluación psiquiátrica y psicosocial completa.";

    if (banderasRojas.length > 0) {
      indicacion += ` Banderas de alerta inmediata identificadas: ${banderasRojas.join(", ")}. Mantener supervisión estricta 1:1 sin acceso a elementos lesivos.`;
    }

    return {
      puntaje: suma,
      completitud: `${respondidos}/${SAD_PERSONS_ITEMS.length} respondidos`,
      nivelHistorico: tramoHistorico,
      factoresPresentes: factoresPresentes,
      banderasRojas: banderasRojas,
      indicacionClinica: indicacion,
      respondidos: respondidos,
      total: SAD_PERSONS_ITEMS.length,
      esCompleto: esCompleto
    };
  }

  /* ==========================================================================
     4. ESCALA ANTROPOMÉTRICA IMC (Índice de Masa Corporal / Quetelet)
     ========================================================================== */
  function calcularIMC(pesoKg, tallaCmOMetros) {
    const peso = parseFloat(pesoKg);
    let talla = parseFloat(tallaCmOMetros);

    if (!Number.isFinite(peso) || peso <= 0 || !Number.isFinite(talla) || talla <= 0) {
      return {
        imc: null,
        clasificacion: "Datos insuficientes",
        pesoMinNormal: null,
        pesoMaxNormal: null,
        esValido: false
      };
    }

    // Convertir a metros si el usuario ingresó centímetros (ej: 170 -> 1.70)
    if (talla > 3.0) {
      talla = talla / 100.0;
    }

    if (talla < 0.4 || talla > 2.5) {
      return { imc: null, clasificacion: "Talla fuera de rango biológico", esValido: false };
    }

    const imc = Math.round((peso / (talla * talla)) * 10) / 10;

    let clasificacion = "";
    let claseSeveridad = "verde";

    if (imc < 18.5) {
      clasificacion = "Bajo peso";
      claseSeveridad = "amarillo";
    } else if (imc < 25.0) {
      clasificacion = "Peso normal (Eutrófico)";
      claseSeveridad = "verde";
    } else if (imc < 30.0) {
      clasificacion = "Sobrepeso (Pre-obesidad)";
      claseSeveridad = "amarillo";
    } else if (imc < 35.0) {
      clasificacion = "Obesidad Grado I";
      claseSeveridad = "naranja";
    } else if (imc < 40.0) {
      clasificacion = "Obesidad Grado II";
      claseSeveridad = "rojo";
    } else {
      clasificacion = "Obesidad Grado III (Mórbida)";
      claseSeveridad = "rojo";
    }

    // Rango de peso saludable estimado para esta talla (IMC 18.5 - 24.9)
    const pesoMinNormal = Math.round(18.5 * talla * talla * 10) / 10;
    const pesoMaxNormal = Math.round(24.9 * talla * talla * 10) / 10;

    return {
      imc: imc,
      clasificacion: clasificacion,
      claseSeveridad: claseSeveridad,
      pesoKg: peso,
      tallaM: talla,
      pesoMinNormal: pesoMinNormal,
      pesoMaxNormal: pesoMaxNormal,
      esValido: true
    };
  }

  /* ==========================================================================
     Objeto Principal CalculadorasClinicas
     ========================================================================== */
  const CalculadorasClinicas = {
    // Escalas anidadas
    pss: {
      SISTEMAS: PSS_SISTEMAS,
      GRADOS: PSS_GRADOS,
      calcular: calcularPSS
    },
    pop: {
      COMPONENTES: POP_COMPONENTES,
      calcular: calcularPOP
    },
    sadPersons: {
      ITEMS: SAD_PERSONS_ITEMS,
      calcular: calcularSadPersons
    },
    imc: {
      calcular: calcularIMC
    },

    // Métodos directos de conveniencia
    PSS_SISTEMAS: PSS_SISTEMAS,
    PSS_GRADOS: PSS_GRADOS,
    POP_COMPONENTES: POP_COMPONENTES,
    SAD_PERSONS_ITEMS: SAD_PERSONS_ITEMS,
    calcularPSS: calcularPSS,
    calcularPOP: calcularPOP,
    calcularSadPersons: calcularSadPersons,
    calcularIMC: calcularIMC,

    // Utilidades generales
    parsearPuntaje: parsearPuntaje
  };

  // Exportación Universal
  if (typeof module !== "undefined" && module.exports) {
    module.exports = CalculadorasClinicas;
  }
  global.CalculadorasClinicas = CalculadorasClinicas;

})(typeof window !== "undefined" ? window : globalThis);
