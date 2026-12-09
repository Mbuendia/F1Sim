# MD28 — Iconos propios en SVG con VectorCraft

Sprint 17. Alcance y contrato aprobados por el usuario el 04/12/2026 (opción A, «Sí, adelante con A»); estilo aprobado con la
hoja de la tanda 1 («Sí, sigue»). Test: `tests/modules/icons-md28.mjs`.

## Cómo está hecho

- **Dibujo**: `design/icons/iconos.vectorcraft`, un artboard de 24×24 por icono, con el nombre del componente. Rejilla de 24,
  trazo de 2 con puntas y esquinas redondeadas, sin relleno; el dibujo queda a 1 px del borde como mínimo para que el trazo no
  se corte. Solo dibujos propios: ninguno repite la geometría de lucide (lo comprueba el test con
  `tests/fixtures/md28-lucide-0.475.json`).
- **Exportación**: desde VectorCraft, un SVG por artboard en `design/icons/svg/icon-<Nombre>.svg`.
- **Componentes**: `node scripts/build-icons.mjs` genera `src/icons`: un archivo por icono, `base.tsx` con lo común e
  `index.ts`, que los reexporta, para que cada pantalla lleve en su trozo del paquete solo los iconos que usa (con
  `--check` solo comprueba que está al día). Cada icono acepta `size` (24), `color` (`currentColor`), `strokeWidth` (2),
  `className`, `fill` y cualquier `aria-*`; sin nombre accesible (`aria-label` o `aria-labelledby`) queda oculto a los
  lectores de pantalla (`aria-hidden`), y con él lleva `role="img"`.
- **Uso**: en cada pantalla solo cambió la línea del `import` (de `lucide-react` a `src/icons`); `lucide-react` ya no está
  en el proyecto.
- **Hoja**: `node scripts/icon-sheet.mjs` dibuja `docs/md28-hoja.png`, todos a 14, 16, 18 y 20 px en claro y oscuro.

Para añadir un icono: un artboard nuevo de 24×24 en el documento, exportar los SVG y `node scripts/build-icons.mjs`.

## Los 123 iconos y dónde salen

| Icono | Archivos | Dónde |
|---|---|---|
| Activity | 1 | `components/HomeScreen.tsx` |
| AlertOctagon | 1 | `components/DnfNotificationModal.tsx` |
| AlertTriangle | 4 | `components/HomeScreen.tsx`, `components/Leaderboard.tsx`, `components/SpyPanel.tsx`, `components/WallPanel.tsx` |
| ArrowDown | 1 | `components/WallPanel.tsx` |
| ArrowLeft | 13 | `App.tsx`, `components/ChallengeChronicle.tsx`, `components/ChallengeCollectionScreen.tsx`, `components/ChallengeStartScreen.tsx`, `components/CircuitSheet.tsx`, `components/DriverSheet.tsx`, `components/FirstRunScreen.tsx`, `components/FreeRaceWizard.tsx`, `components/NewCareerScreen.tsx`, `components/SavesScreen.tsx`, `components/SeasonPresentation.tsx`, `components/SettingsScreen.tsx`, `components/WinterScreen.tsx` |
| ArrowRight | 11 | `components/ChallengeDecisionScreen.tsx`, `components/ChallengeNewspaperScreen.tsx`, `components/ChallengePressScreen.tsx`, `components/DriverSheet.tsx`, `components/FirstRunScreen.tsx`, `components/FreeRaceWizard.tsx`, `components/HubHome.tsx`, `components/RacePlanScreen.tsx`, `components/RoundReportScreen.tsx`, `components/SeasonPresentation.tsx`, `components/WinterScreen.tsx` |
| ArrowUp | 1 | `components/WallPanel.tsx` |
| ArrowUpDown | 1 | `components/BoxControls.tsx` |
| Award | 1 | `components/HomeScreen.tsx` |
| BadgeCheck | 1 | `components/Rebufo.tsx` |
| BarChart3 | 1 | `components/HomeScreen.tsx` |
| Battery | 1 | `components/BottomTelemetryDock.tsx` |
| Bell | 1 | `components/Rebufo.tsx` |
| BookOpen | 1 | `components/GameMenuScreen.tsx` |
| Bot | 1 | `components/AiStatusBadge.tsx` |
| Box | 1 | `components/DecisionVisual.tsx` |
| Building2 | 1 | `components/HubHeader.tsx` |
| Camera | 1 | `App.tsx` |
| CarFront | 2 | `components/HomeScreen.tsx`, `components/HubHeader.tsx` |
| Check | 8 | `components/ChallengeEventScreen.tsx`, `components/CircuitSheet.tsx`, `components/FreeRaceWizard.tsx`, `components/PracticePanel.tsx`, `components/PreseasonScreen.tsx`, `components/RacePlanScreen.tsx`, `components/RaceWeekendPanel.tsx`, `components/RoomScreens.tsx` |
| CheckCircle2 | 2 | `components/D20LuckModal.tsx`, `components/HomeScreen.tsx` |
| ChevronDown | 2 | `components/BottomTelemetryDock.tsx`, `components/GameMenu.tsx` |
| ChevronLeft | 1 | `components/WallProposals.tsx` |
| ChevronRight | 1 | `components/QualifyingLive.tsx` |
| ChevronUp | 1 | `components/BottomTelemetryDock.tsx` |
| CircleDot | 2 | `components/HomeScreen.tsx`, `components/RightStatsPanel.tsx` |
| ClipboardList | 1 | `components/PracticePanel.tsx` |
| Clock | 1 | `components/StaffPanel.tsx` |
| Cloud | 1 | `components/WeatherScenarioSelect.tsx` |
| CloudDrizzle | 1 | `components/WeatherScenarioSelect.tsx` |
| CloudLightning | 1 | `components/WeatherScenarioSelect.tsx` |
| CloudRain | 6 | `components/BoxControls.tsx`, `components/HomeScreen.tsx`, `components/HubHome.tsx`, `components/RaceWeekendPanel.tsx`, `components/RightStatsPanel.tsx`, `components/WeatherScenarioSelect.tsx` |
| CloudSun | 2 | `components/ClientRace.tsx`, `components/RaceCanvas.tsx` |
| Code2 | 1 | `components/SettingsScreen.tsx` |
| Compass | 3 | `components/HomeScreen.tsx`, `components/RaceCanvas.tsx`, `components/RightStatsPanel.tsx` |
| Copy | 1 | `components/RoomScreens.tsx` |
| Crown | 1 | `components/BottomTelemetryDock.tsx` |
| Dices | 3 | `components/BoxControls.tsx`, `components/ChallengeStartScreen.tsx`, `components/D20LuckModal.tsx` |
| Disc | 1 | `components/HomeScreen.tsx` |
| Download | 6 | `components/AiModelList.tsx`, `components/ChallengeChronicle.tsx`, `components/ChallengeEndScreen.tsx`, `components/GameMenu.tsx`, `components/RadioSettings.tsx`, `components/SavesScreen.tsx` |
| Droplets | 1 | `components/RightStatsPanel.tsx` |
| ExternalLink | 3 | `components/CircuitSheet.tsx`, `components/HomeScreen.tsx`, `components/SettingsScreen.tsx` |
| Eye | 2 | `components/RoomScreens.tsx`, `components/SpyPanel.tsx` |
| FastForward | 2 | `components/RaceWeekendPanel.tsx`, `components/SpeedControls.tsx` |
| Flag | 7 | `components/BottomTelemetryDock.tsx`, `components/GameMenuScreen.tsx`, `components/HomeScreen.tsx`, `components/HubHeader.tsx`, `components/HubHome.tsx`, `components/RaceFormatSelect.tsx`, `components/StartLights.tsx` |
| Flame | 1 | `components/HomeScreen.tsx` |
| FlaskConical | 1 | `components/HomeScreen.tsx` |
| FolderOpen | 2 | `components/GameMenuScreen.tsx`, `components/SavesScreen.tsx` |
| Fuel | 2 | `components/BoxControls.tsx`, `components/WallPanel.tsx` |
| Gamepad2 | 1 | `components/SettingsScreen.tsx` |
| Gauge | 7 | `components/BottomTelemetryDock.tsx`, `components/BoxControls.tsx`, `components/HomeScreen.tsx`, `components/PracticePanel.tsx`, `components/RaceTabs.tsx`, `components/RightStatsPanel.tsx`, `components/WallProposals.tsx` |
| Gem | 1 | `components/ChallengeEventScreen.tsx` |
| Globe | 1 | `components/HomeScreen.tsx` |
| Hand | 1 | `components/ClientRace.tsx` |
| HardDrive | 1 | `components/SettingsScreen.tsx` |
| Heart | 1 | `components/Rebufo.tsx` |
| History | 2 | `components/HomeScreen.tsx`, `components/RightStatsPanel.tsx` |
| Home | 3 | `components/ChallengeEndScreen.tsx`, `components/HubHeader.tsx`, `components/PodiumModal.tsx` |
| Hourglass | 1 | `components/BoxControls.tsx` |
| Infinity | 1 | `components/GameMenuScreen.tsx` |
| Info | 1 | `components/FreeRaceWizard.tsx` |
| Layers | 1 | `components/HomeScreen.tsx` |
| ListChecks | 1 | `components/HubHome.tsx` |
| ListOrdered | 3 | `App.tsx`, `components/ClientRace.tsx`, `components/RaceTabs.tsx` |
| Lock | 2 | `components/BoxControls.tsx`, `components/ChallengeStartScreen.tsx` |
| LogIn | 1 | `components/GameMenuScreen.tsx` |
| LogOut | 4 | `components/ClientRace.tsx`, `components/GameMenu.tsx`, `components/LeaveRaceDialog.tsx`, `components/RoomScreens.tsx` |
| Map | 1 | `components/RaceTabs.tsx` |
| MapPin | 2 | `components/HomeScreen.tsx`, `components/RaceHeader.tsx` |
| Maximize2 | 1 | `App.tsx` |
| Medal | 1 | `components/HomeScreen.tsx` |
| Menu | 1 | `components/RaceMenu.tsx` |
| MessageCircle | 1 | `components/Rebufo.tsx` |
| Mic | 3 | `components/ChallengePressScreen.tsx`, `components/RadioPanel.tsx`, `components/RadioSettings.tsx` |
| Minus | 2 | `components/PreseasonScreen.tsx`, `components/RacePlanScreen.tsx` |
| Monitor | 2 | `components/FirstRunScreen.tsx`, `components/SettingsScreen.tsx` |
| Mountain | 1 | `components/HomeScreen.tsx` |
| MousePointerClick | 1 | `components/BottomTelemetryDock.tsx` |
| Navigation | 1 | `components/RaceHeader.tsx` |
| Newspaper | 1 | `components/ChallengeKiosk.tsx` |
| PanelRight | 1 | `App.tsx` |
| Pause | 1 | `components/SpeedControls.tsx` |
| PenLine | 1 | `components/ChallengeStartScreen.tsx` |
| Play | 11 | `components/ClientRace.tsx`, `components/FreeRaceWizard.tsx`, `components/GameMenuScreen.tsx`, `components/HomeScreen.tsx`, `components/LandingPage.tsx`, `components/NewCareerScreen.tsx`, `components/RaceWeekendPanel.tsx`, `components/ResumeRaceBanner.tsx`, `components/RoomScreens.tsx`, `components/SpeedControls.tsx`, `components/StartLights.tsx` |
| Plus | 2 | `components/PreseasonScreen.tsx`, `components/RacePlanScreen.tsx` |
| PlusCircle | 1 | `components/GameMenuScreen.tsx` |
| Radio | 9 | `components/AiStatusBadge.tsx`, `components/BoxControls.tsx`, `components/ClientRace.tsx`, `components/FirstRunScreen.tsx`, `components/LandingPage.tsx`, `components/RaceTabs.tsx`, `components/RadioPanel.tsx`, `components/RightStatsPanel.tsx`, `components/SettingsScreen.tsx` |
| RefreshCw | 2 | `components/HomeScreen.tsx`, `components/UpdateNotice.tsx` |
| Repeat2 | 1 | `components/Rebufo.tsx` |
| Rocket | 1 | `components/HomeScreen.tsx` |
| RotateCcw | 3 | `components/ChallengeEndScreen.tsx`, `components/HomeScreen.tsx`, `components/PodiumModal.tsx` |
| RotateCw | 3 | `App.tsx`, `components/HomeScreen.tsx`, `components/RaceCanvas.tsx` |
| Ruler | 1 | `components/HomeScreen.tsx` |
| Save | 1 | `components/GameMenu.tsx` |
| Send | 1 | `components/RadioPanel.tsx` |
| Settings | 2 | `components/GameMenuScreen.tsx`, `components/HomeScreen.tsx` |
| Shield | 1 | `components/HomeScreen.tsx` |
| ShieldAlert | 2 | `components/D20LuckModal.tsx`, `components/HomeScreen.tsx` |
| ShieldCheck | 1 | `components/SpyPanel.tsx` |
| Siren | 1 | `components/HomeScreen.tsx` |
| SkipForward | 3 | `components/ChallengeStartScreen.tsx`, `components/QualifyingLive.tsx`, `components/SeasonPresentation.tsx` |
| Smartphone | 2 | `components/Rebufo.tsx`, `components/RotateNotice.tsx` |
| Sparkles | 3 | `components/D20LuckModal.tsx`, `components/HomeScreen.tsx`, `components/PodiumModal.tsx` |
| Sun | 2 | `components/RightStatsPanel.tsx`, `components/WeatherScenarioSelect.tsx` |
| Swords | 1 | `components/BoxControls.tsx` |
| Target | 1 | `components/HomeScreen.tsx` |
| Thermometer | 1 | `components/RightStatsPanel.tsx` |
| Timer | 5 | `components/HomeScreen.tsx`, `components/Leaderboard.tsx`, `components/PracticePanel.tsx`, `components/RaceFormatSelect.tsx`, `components/RightStatsPanel.tsx` |
| Trash2 | 3 | `components/AiModelList.tsx`, `components/RadioSettings.tsx`, `components/SavesScreen.tsx` |
| TrendingDown | 2 | `components/HomeScreen.tsx`, `components/RightStatsPanel.tsx` |
| TrendingUp | 1 | `components/HomeScreen.tsx` |
| Trophy | 3 | `components/GameMenuScreen.tsx`, `components/HomeScreen.tsx`, `components/PodiumModal.tsx` |
| Upload | 1 | `components/SavesScreen.tsx` |
| UserPlus | 1 | `components/StaffPanel.tsx` |
| UserRound | 1 | `components/FreeRaceWizard.tsx` |
| Users | 4 | `components/GameMenuScreen.tsx`, `components/HomeScreen.tsx`, `components/HubHeader.tsx`, `components/RoomScreens.tsx` |
| Volume2 | 1 | `components/SettingsScreen.tsx` |
| Wind | 2 | `components/HomeScreen.tsx`, `components/RightStatsPanel.tsx` |
| Wrench | 4 | `components/BoxControls.tsx`, `components/HomeScreen.tsx`, `components/PitStopSummary.tsx`, `components/PracticePanel.tsx` |
| X | 9 | `components/AiModelList.tsx`, `components/ClientRace.tsx`, `components/DnfNotificationModal.tsx`, `components/RaceMenu.tsx`, `components/RadioPanel.tsx`, `components/RadioSettings.tsx`, `components/Rebufo.tsx`, `components/RoomScreens.tsx`, `components/WallProposals.tsx` |
| Zap | 8 | `components/BottomTelemetryDock.tsx`, `components/BoxControls.tsx`, `components/D20LuckModal.tsx`, `components/DrsStatusBadge.tsx`, `components/HomeScreen.tsx`, `components/RaceFormatSelect.tsx`, `components/RightStatsPanel.tsx`, `components/WallPanel.tsx` |
| ZoomIn | 1 | `App.tsx` |
| ZoomOut | 1 | `App.tsx` |
