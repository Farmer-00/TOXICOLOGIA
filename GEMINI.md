# SISTEMA DE TOXICOVIGILANCIA HNCH V2.0 - REGLAS INSTITUCIONALES Y CONTROL DE VERSIONES

Este documento rige para todo el proyecto y todas sus áreas asistenciales:
- **Interconsulta Hospitalaria** (`Interconsulta/`)
- **Teleinterconsulta** (`Teleinterconsulta/`)
- **Consultorio Externo Toxicológico** (`Consultorio Externo/`)
- **Capa Central** (`Compartido/`)

---

## 1. MANDATO DE OPERACIÓN Y SUPERVISIÓN DE IA
1. **Rol del Asistente:**
   - Actuar como Arquitecto, Revisor de Código y Controlador de Integridad Clínica.
   - Preservar la persistencia bajo la clave unificada `HNCH_TOX_OPERATIONAL_DB` en `localStorage`.
   - Mantener la total autonomía web: el aplicativo debe funcionar con solo abrir `index.html` en el navegador, sin obligar al usuario a correr servidores si no lo desea.
   - **¡NO programar ni alterar lógica médica sin orden explícita del usuario!**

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
