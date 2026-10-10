# SISTEMA DE TOXICOVIGILANCIA HNCH V2.0 - REGLAS INSTITUCIONALES Y CONTROL DE VERSIONES

Este documento rige para todo el proyecto y todas sus áreas asistenciales:
- **Interconsulta Hospitalaria** (`Interconsulta/`)
- **Teleinterconsulta** (`Teleinterconsulta/`)
- **Consultorio Externo Toxicológico** (`Consultorio Externo/`)
- **Capa Central** (`Compartido/`)

---

## 1. MANDATO DE OPERACIÓN Y SUPERVISIÓN DE IA
1. **Rol del Centro de Control (Arquitecto):**
   - Diseñar las soluciones y entregar los requerimientos técnicos en bloques de código markdown independientes ("ventanitas"), especificando la conversación destinataria (`01. COMPARTIDO`, `02. CONSULTA EXTERNA`, `03. TELEINTERCONSULTA`, `04. INTERCONSULTA`) para que el usuario los copie y pegue manualmente.
   - **Formato estricto de ventanitas:** Cada prompt técnico debe presentarse en **una sola ventanita (un único bloque de código limpio, sin sub-bloques anidados)**, permitiendo que el usuario copie todo el prompt con un solo clic.
   - ¡ESTRICTAMENTE PROHIBIDO alterar o programar código de los módulos desde esta conversación! Solo se formula el prompt técnico o se audita el repositorio cuando el usuario lo solicite.
   - No ejecutar despachos automáticos en segundo plano hacia otros módulos.
2. **Rol de las Conversaciones Modulares:**
   - Ejecutar con precisión el prompt técnico recibido en su respectivo ámbito de trabajo.
   - **Regla de comunicación limpia:** Responder de manera directa y concisa sin repetir ni imprimir obligatoriamente el bloque de cita del prompt al inicio de su respuesta.
3. **Persistencia y Arquitectura General:**
   - Preservar la persistencia bajo la clave unificada `HNCH_TOX_OPERATIONAL_DB` en `localStorage`.
   - Mantener la total autonomía web: el aplicativo debe funcionar con solo abrir `index.html` en el navegador, sin obligar al usuario a correr servidores si no lo desea.


---

## 2. CONTROL DE VERSIONES Y SINCRONIZACIÓN AUTOMÁTICA CON GITHUB
- **Repositorio Oficial en GitHub:** `https://github.com/Farmer-00/TOXICOLOGIA.git`
- **Rama Oficial:** `main`
- **Autor de Git:** `Gerson <gersonvilcaa@gmail.com>`

### Comando Clave: "Guarda todo"
Cada vez que el usuario diga **`"Guarda todo"`** (o variaciones como *"guarda todo"*, *"guarda y sube"*, etc.):
El asistente ejecutará automáticamente el siguiente flujo completo:
1. `git add .` (respetando el archivo `.gitignore` para no subir temporales de Word `~$*` ni archivos de sistema).
2. Crear un commit claro y descriptivo con los cambios realizados:
   `git commit -m "tipo: descripción de lo realizado"`
3. Subir de inmediato a GitHub:
   `git push origin main`
4. Confirmar al usuario con el hash del commit y el estado limpio del repositorio.
