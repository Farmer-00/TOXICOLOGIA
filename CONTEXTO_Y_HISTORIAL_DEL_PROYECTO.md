# HISTORIAL, CONTEXTO Y ESTADO DEL PROYECTO â€” SISTEMA V2.0 MODULAR
**Hospital Nacional Cayetano Heredia (HNCH) â€” Centro de InformaciÃ³n y Asistencia ToxicolÃ³gica (CIAT)**
**Director:** Dr. MoisÃ©s Torres Maure (CMP: 34120 â€” RNE: 18940)
**Identificadores de Conversaciones:**
- Origen Matriz V1.0/V2.0: `conversation://e3d21dc5-60cc-41ad-aa4a-0a86ab2fe86b`
- AuditorÃ­a, Testeo y Arquitectura Unificada: `conversation://9df462f6-05e6-4f31-bc6e-00c13279d324`
**Fecha de ActualizaciÃ³n:** Septiembre 2026

---

## 1. Â¿QuÃ© es este aplicativo?
Es una suite clÃ­nica integral de toxicovigilancia para el registro, triaje, cÃ¡lculo de escalas mÃ©dicas automatizadas (PSS, POP, SAD PERSONS), bÃºsqueda asistida de diagnÃ³sticos CIE-10 (76 cÃ³digos validados), seguimiento longitudinal de pacientes por DNI y generaciÃ³n de informes oficiales en PDF para el CIAT - HNCH.

### Modalidades asistenciales modulares:
1. **Interconsulta Hospitalaria (Presencial):** Pacientes en Shock Trauma, Emergencia, HospitalizaciÃ³n y UCI.
   - Carpeta: `Interconsulta/`
   - Salida PDF: `Interconsulta/GeneraciÃ³n PDF Interconsulta/`
2. **Teleinterconsulta (Remota):** Asistencia toxicolÃ³gica a distancia para IPRESS a nivel nacional.
   - Carpeta: `Teleinterconsulta/`
   - Salida PDF: `Teleinterconsulta/GeneraciÃ³n PDF Teleinterconsulta/`
3. **Consultorio Externo ToxicolÃ³gico:** EvaluaciÃ³n ambulatoria, medicina ocupacional y ambiental.
   - Carpeta: `Consultorio Externo/`
   - Salida PDF: `Consultorio Externo/GeneraciÃ³n PDF Consultorio Externo/`

---

## 2. Arquitectura del Sistema V2.0 Modular

1. **Portal Matriz (`index.html`):**
   - Enrutador central con diseÃ±o mÃ©dico institucional.
   - **Buscador RÃ¡pido DNI / Historia ClÃ­nica:** consulta en tiempo real antecedentes del paciente en los 3 mÃ³dulos y despliega su lÃ­nea de tiempo longitudinal con alertas clÃ­nicas (intoxicaciones recurrentes, intentos suicidas, exposiciones ocupacionales).
   - Selector directo de las 3 modalidades con conteo dinÃ¡mico de casos.
   - Indicador reactivo de conectividad con el microservicio local (puerto 8765).
   - Acceso directo a la Bandeja Unificada y Respaldo.

2. **Capa Compartida (`Compartido/`):**
   - `css/estilos_base.css`: Estilos homogÃ©neos institucionales HNCH.
   - `js/motor_almacenamiento.js`: Persistencia centralizada bajo la clave unificada `HNCH_TOX_OPERATIONAL_DB` con sincronizaciÃ³n atÃ³mica hacia el microservicio.
   - `js/buscador_dni.js`: Motor de agregaciÃ³n longitudinal y autocompletado entre Ã¡reas.
   - `js/catalogo_cie10.js` y `datos/catalogo_cie10_76.json`: CatÃ¡logo oficial de diagnÃ³sticos toxicolÃ³gicos.
   - `js/calculadoras_clinicas.js`: Motor matemÃ¡tico de severidad (PSS, POP, SAD PERSONS).
   - `vistas/casos_registrados.html`: Bandeja unificada de casos con visualizaciÃ³n de ficha integral y reimpresiÃ³n de PDF.
   - `vistas/respaldo_configuracion.html`: Panel de auditorÃ­a, sincronizaciÃ³n y descarga de respaldos JSON.

3. **Operación 100% Autónoma en Navegador Web (Sin Instalación):**
   - El sistema opera de forma nativa directamente en Microsoft Edge o Google Chrome.
   - Base de datos local permanente mediante `localStorage` (`HNCH_TOX_OPERATIONAL_DB`).
   - Generación e impresión de informes PDF oficial vía motor de impresión del navegador (`Ctrl + P` / Guardar como PDF).
   - Exportación de copias de seguridad inmediatas en formato JSON y Excel (CSV con BOM).

4. **Acceso Operativo:**
   - **`index.html`**: Se abre directamente con doble clic en cualquier navegador web.
   - No requiere instalaciones, permisos de administrador ni ejecución de consolas.

5. **Carpeta de Seguridad y Archivo Histórico (`_Historico/`):**
   - Contiene respaldos de versiones monolíticas anteriores y scripts de microservicio archivados (`ABRIR_SISTEMA_V2.bat`, `SERVIDOR_LOCAL_V2.ps1`, etc.).