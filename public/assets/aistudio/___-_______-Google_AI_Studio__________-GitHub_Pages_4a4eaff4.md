# Master Prompt for Google AI Studio (Single-File 3D Game for GitHub Pages)

העתיקי והדביקי את הטקסט הבא ישירות לתוך **Google AI Studio** כדי לייצר גרסת **Full-Stack / Single-File HTML5** משוכללת ומוכנה להעלאה ישירה ל-**GitHub Pages**:

---

```text
You are a senior Creative Technologist, 3D WebGL Game Developer (Three.js r128), and Pedagogical UX Designer.
Build a complete, production-ready, SINGLE-FILE HTML5 web application (`index.html`) in Hebrew (`lang="he" dir="rtl"`) ready to be hosted directly on GitHub Pages with ZERO build steps and ZERO external local assets (all textures, sounds, and 3D models must be procedurally generated in code).

### 1. TITLE & THEME
- Title: "מכל קצוות הלב אל ההר" (From Every Corner to the Mount)
- Theme: The centrality of the Jerusalem Temple (Beit HaMikdash) and the High Priest's Breastplate (Choshen Mishpat) as a unifying, grounding anchor in Jewish heritage — experienced through Embodied Learning (Grounding, Uncertainty, Balance, Attunement).
- Framing Story: Connect the concept to J.R.R. Tolkien's "The Lord of the Rings" — instead of "One Ring to rule them all" through force, different tribes hold unique stones/qualities (like the 12 stones of the Choshen) and voluntarily unite four rings of somatic-cultural qualities (Emerald: 4, Amber: ס, Turquoise: 2, Purple: מ) into a harmonious order (`4ס2מ`).
- Target Audience: Adult learners — B.Ed / M.Ed students in Teaching, Educational Leadership, and Counseling.

### 2. VISUAL & 3D ARCHITECTURE (Three.js r128)
- Two-Group Scene: `worldGroup` (open world) and `arcadeGroup` (dedicated 3D challenge arena).
- Topography — Mount Moriah: A stepped Jerusalem limestone mountain with wide ascending stairs.
  - Implement `getTerrainHeight(x, z)` so the player and NPC peers smoothly climb and descend the stairs and slopes without clipping into the mountain.
  - Implement `resolveCollisions(pos)` so the player cannot walk through the Temple walls, pillars, menorahs, or the High Priest.
- Hero 3D Landmarks on top of Mount Moriah:
  - The Temple building with Jerusalem stone procedural canvas texture, golden cornice, dark inner doorway, and two gilded pillars (Jachin and Boaz).
  - Floating Choshen Mishpat (Priestly Breastplate) above the doorway with 12 distinct glowing gemstones (4 rows x 3 columns) rotating and pulsing subtly.
  - Two detailed Golden Seven-Branched Menorahs flanking the entrance with animated flickering flames (`menorahFlames`).
  - Detailed High Priest NPC (`buildHighPriest`) wearing white turban (מצנפת), golden forehead plate (ציץ), blue robe (מעיל תכלת), ephod, and chest breastplate.
- Surrounding Environment: Grass terrain with procedural canvas texture, central stone plaza, 4 stone pathways leading to 4 themed pavilions, 12 stylized trees, and 3 animated NPC peers (נועה, דניאל, מאיה) walking in orbits around the plaza.
- Player Character: High-detail anatomical 3D figure (`createDetailedHuman`) with gender toggle (אישה / גבר), walking animation (legs/arms swing), and floating Aura Rings around the body for each completed station.

### 3. CAMERA, CONTROLS & LIGHTING
- 3 Camera Modes (toggle via button or key `C`):
  - Mode 0: Third-person behind the character (`ArrowUp`/`W` forward, `ArrowDown`/`S` backward, `ArrowLeft`/`A` turn left smoothly, `ArrowRight`/`D` turn right smoothly).
  - Mode 1: First-person from character eyes (character mesh hidden, same relative controls).
  - Mode 2: Top-down strategic view (screen-relative movement with smooth yaw interpolation).
- 4 Lighting Cycles (Day, Sunset, Night, Dawn) updating sky background, fog, HemisphereLight, and DirectionalLight.
- Full-responsive mobile touch controls (optional subtle on-screen D-pad on small screens).

### 4. THE 4 SOMATIC-CULTURAL STATIONS & 3D ARCADE GAMES
Each station has: a modal with badge, somatic exercise (45s), multiple-choice insight question, reflection textarea, "Save to Journal" button, and "🎮 הפעל אתגר 3D" button.
1. Station 1 — אבן השתייה והכיור (Emerald `#10b981`, Code `4`, Tag `#שלב_1_עיגון`):
   - 3D Arcade: "מגדל אבני האיזון" — hold `Space` or button for 3s to stabilize the glowing stone to 100%.
2. Station 2 — חושן המשפט (Amber `#f59e0b`, Code `ס`, Tag `#שלב_2_אי_ודאות`):
   - 3D Arcade: "שביל האבנים המזמר (Simon)" — watch/listen to a 3-color glowing sequence (`1`/`2`/`3` pads with distinct Web Audio chimes) and repeat it. Includes a "💡 רמז (האר שוב)" replay button.
3. Station 3 — מזבח העולה והמעמדות (Turquoise `#06b6d4`, Code `2`, Tag `#שלב_3_איזון`):
   - 3D Arcade: "גשר החבלים המתנדנד" — swaying bridge tilts sinusoidally; player balances the rolling ball with `ArrowLeft`/`ArrowRight` (`A`/`D`) to reach 100% progress. Falling off plays a splash sound.
4. Station 4 — מנורת 7 הקנים והקטורת (Purple `#a855f7`, Code `מ`, Tag `#שלב_4_מיזוג`):
   - 3D Arcade: "ריקוד הסנכרון" — follow a moving golden light orb with `ArrowLeft`/`ArrowRight` (`A`/`D`) within a forgiving tolerance zone to charge harmony to 100%.

### 5. FINAL INTEGRATION GATE (`4ס2מ`) & CLIMAX 3D EFFECT
- Approaching the Temple stairs opens the Integration Gate modal.
- Includes a "💡 הצג רמז לצופן" button revealing the order: `אמרלד (4) ← ענבר (ס) ← טורקיז (2) ← סגול (מ)`.
- When the user enters `4ס2מ`:
  - Play a harmonious 5-note Web Audio chord (`C4-E4-G4-C5-E5`).
  - Trigger `triggerIntegrationEffect3D()`: spawn a tall golden vertical light beam from Mount Moriah to the sky, brighten all 12 Choshen gemstones and all 14 Menorah flames permanently, and unite all 4 colored energy rings spinning together in front of the Breastplate.
  - Display the 60-second group somatic activity ("מעגל החושן האנושי") and a final reflection input with PDF export.

### 6. FULL-STACK LOCAL PERSISTENCE, DIALOGUE CARDS & ADMIN DASHBOARD
- Persist state (`completedStations`, `journal`, `gender`, `lightingMode`) automatically in `localStorage`.
- Heritage Dialogue Cards Modal (`💬 כרטיסי שיח`): 5 interactive flashcards telling the story of the Temple symbols (ירושלים כציר מאחד, אבן השתייה והכיור, 12 אבני החושן, מוסד המעמדות, אגד פנימי ושלום — הרב קוק) with discussion questions.
- Reflection Journal Modal (`📓 יומן`): view tagged entries, copy to clipboard, and export a clean RTL printable PDF (`window.print()`).
- Lecturer/Admin Dashboard (`📊 ניהול`): displays completion KPIs, filter dropdown by station tag, JSON export download, PDF export, and reset progress button.

### 7. TECHNICAL & QUALITY REQUIREMENTS
- Output ONLY a single complete, valid, self-contained `index.html` file from `<!DOCTYPE html>` to `</html>`.
- Use Tailwind CSS CDN, Google Fonts (`Heebo` & `Rubik`), and Three.js `r128` CDN.
- Use procedural Web Audio API (`playChime`, `playSplashSound`, `playChord`) safely unlocked on first user gesture.
- Guarantee ZERO ReferenceErrors, ZERO duplicate function declarations, and graceful `try/catch` initialization.
```