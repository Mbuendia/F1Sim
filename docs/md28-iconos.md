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
| AlertTriangle | 9 | `components/AccidentSelector.tsx`, `components/ComponentsPanel.tsx`, `components/FinancePanel.tsx`, `components/FormationPanel.tsx`, `components/HomeScreen.tsx`, `components/Leaderboard.tsx`, `components/SettingsScreen.tsx`, `components/SpyPanel.tsx`, `components/WallPanel.tsx` |
| ArrowDown | 1 | `components/WallPanel.tsx` |
| ArrowLeft | 16 | `App.tsx`, `components/ChallengeChronicle.tsx`, `components/ChallengeCollectionScreen.tsx`, `components/ChallengeStartScreen.tsx`, `components/CircuitSheet.tsx`, `components/DriverSheet.tsx`, `components/FirstRunScreen.tsx`, `components/FreeRaceWizard.tsx`, `components/HelmetEditor.tsx`, `components/NewCareerScreen.tsx`, `components/RacePlanScreen.tsx`, `components/RaceWeekendPanel.tsx`, `components/SavesScreen.tsx`, `components/SeasonPresentation.tsx`, `components/SettingsScreen.tsx`, `components/WinterScreen.tsx` |
| ArrowRight | 11 | `components/ChallengeDecisionScreen.tsx`, `components/ChallengeNewspaperScreen.tsx`, `components/ChallengePressScreen.tsx`, `components/DriverSheet.tsx`, `components/FirstRunScreen.tsx`, `components/FreeRaceWizard.tsx`, `components/HubHome.tsx`, `components/RoundReportScreen.tsx`, `components/SeasonPresentation.tsx`, `components/WeekendFormatDialog.tsx`, `components/WinterScreen.tsx` |
| ArrowUp | 1 | `components/WallPanel.tsx` |
| ArrowUpDown | 2 | `components/BoxControls.tsx`, `components/SetupPanel.tsx` |
| Award | 2 | `components/FinancePanel.tsx`, `components/HomeScreen.tsx` |
| BadgeCheck | 1 | `components/Rebufo.tsx` |
| BarChart3 | 1 | `components/HomeScreen.tsx` |
| Battery | 2 | `components/BottomTelemetryDock.tsx`, `components/SettingsScreen.tsx` |
| Bell | 1 | `components/Rebufo.tsx` |
| BookOpen | 1 | `components/GameMenuScreen.tsx` |
| Bot | 1 | `components/AiStatusBadge.tsx` |
| Box | 2 | `components/DecisionVisual.tsx`, `components/FinancePanel.tsx` |
| Building2 | 4 | `components/FacilitiesPanel.tsx`, `components/FinancePanel.tsx`, `components/HomeScreen.tsx`, `components/HubHeader.tsx` |
| Camera | 1 | `App.tsx` |
| CarFront | 2 | `components/HomeScreen.tsx`, `components/HubHeader.tsx` |
| Check | 11 | `components/BoxControls.tsx`, `components/ChallengeEventScreen.tsx`, `components/CircuitSheet.tsx`, `components/FormationPanel.tsx`, `components/FreeRaceWizard.tsx`, `components/PracticeDebrief.tsx`, `components/PracticePanel.tsx`, `components/PreseasonScreen.tsx`, `components/RacePlanScreen.tsx`, `components/RaceWeekendPanel.tsx`, `components/RoomScreens.tsx` |
| CheckCircle2 | 2 | `components/D20LuckModal.tsx`, `components/HomeScreen.tsx` |
| ChevronDown | 3 | `components/BottomTelemetryDock.tsx`, `components/GameMenu.tsx`, `components/GameMenuScreen.tsx` |
| ChevronLeft | 1 | `components/WallProposals.tsx` |
| ChevronRight | 7 | `components/CircuitPresentation.tsx`, `components/CurtainScreen.tsx`, `components/FacilitiesPanel.tsx`, `components/PracticeSession.tsx`, `components/PreRaceScreen.tsx`, `components/QualifyingLive.tsx`, `components/WallPartyScreen.tsx` |
| ChevronUp | 1 | `components/BottomTelemetryDock.tsx` |
| CircleDot | 3 | `components/HomeScreen.tsx`, `components/RightStatsPanel.tsx`, `components/WeekendSide.tsx` |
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
| Dices | 4 | `components/BoxControls.tsx`, `components/ChallengeStartScreen.tsx`, `components/D20LuckModal.tsx`, `components/FinancePanel.tsx` |
| Disc | 1 | `components/HomeScreen.tsx` |
| Download | 6 | `components/AiModelList.tsx`, `components/ChallengeChronicle.tsx`, `components/ChallengeEndScreen.tsx`, `components/GameMenu.tsx`, `components/RadioSettings.tsx`, `components/SavesScreen.tsx` |
| Droplets | 1 | `components/RightStatsPanel.tsx` |
| ExternalLink | 3 | `components/CircuitSheet.tsx`, `components/HomeScreen.tsx`, `components/SettingsScreen.tsx` |
| Eye | 5 | `components/DevelopmentPanel.tsx`, `components/PracticePanel.tsx`, `components/RoomScreens.tsx`, `components/SpyPanel.tsx`, `components/StartRadioScreen.tsx` |
| FastForward | 2 | `components/RaceMenu.tsx`, `components/RaceWeekendPanel.tsx` |
| Flag | 15 | `components/AccidentSelector.tsx`, `components/BottomTelemetryDock.tsx`, `components/FinancePanel.tsx`, `components/FormationPanel.tsx`, `components/GameMenuScreen.tsx`, `components/HomeScreen.tsx`, `components/HubHeader.tsx`, `components/HubHome.tsx`, `components/RaceFormatSelect.tsx`, `components/RacePlanScreen.tsx`, `components/SeasonCalendar.tsx`, `components/SettingsScreen.tsx`, `components/StartLights.tsx`, `components/StartRadioScreen.tsx`, `components/WeekendFormatDialog.tsx` |
| Flame | 5 | `components/AccidentSelector.tsx`, `components/FormationPanel.tsx`, `components/HomeScreen.tsx`, `components/RacePlanScreen.tsx`, `components/StartRadioScreen.tsx` |
| FlaskConical | 2 | `components/FinancePanel.tsx`, `components/HomeScreen.tsx` |
| FolderOpen | 2 | `components/GameMenuScreen.tsx`, `components/SavesScreen.tsx` |
| Fuel | 2 | `components/BoxControls.tsx`, `components/WallPanel.tsx` |
| Gamepad2 | 1 | `components/SettingsScreen.tsx` |
| Gauge | 11 | `components/BottomTelemetryDock.tsx`, `components/BoxControls.tsx`, `components/FormationPanel.tsx`, `components/HomeScreen.tsx`, `components/PracticeDebrief.tsx`, `components/PracticePanel.tsx`, `components/RacePlanScreen.tsx`, `components/RaceTabs.tsx`, `components/RightStatsPanel.tsx`, `components/StartRadioScreen.tsx`, `components/WallProposals.tsx` |
| Gem | 1 | `components/ChallengeEventScreen.tsx` |
| Globe | 1 | `components/HomeScreen.tsx` |
| Hand | 2 | `components/ClientRace.tsx`, `components/FacilitiesPanel.tsx` |
| HardDrive | 1 | `components/SettingsScreen.tsx` |
| Heart | 1 | `components/Rebufo.tsx` |
| History | 2 | `components/HomeScreen.tsx`, `components/RightStatsPanel.tsx` |
| Home | 3 | `components/ChallengeEndScreen.tsx`, `components/HubHeader.tsx`, `components/PodiumModal.tsx` |
| Hourglass | 3 | `components/BoxControls.tsx`, `components/FacilitiesPanel.tsx`, `components/FinancePanel.tsx` |
| Infinity | 1 | `components/GameMenuScreen.tsx` |
| Info | 5 | `components/FacilitiesPanel.tsx`, `components/FinancePanel.tsx`, `components/FreeRaceWizard.tsx`, `components/LiveryEditor.tsx`, `components/RaceCanvas.tsx` |
| Layers | 2 | `components/HomeScreen.tsx`, `components/SettingsScreen.tsx` |
| ListChecks | 1 | `components/HubHome.tsx` |
| ListOrdered | 6 | `App.tsx`, `components/ClientRace.tsx`, `components/RacePlanScreen.tsx`, `components/RaceTabs.tsx`, `components/SeasonCalendar.tsx`, `components/StartRadioScreen.tsx` |
| Lock | 3 | `components/BoxControls.tsx`, `components/ChallengeStartScreen.tsx`, `components/SetupPanel.tsx` |
| LogIn | 1 | `components/GameMenuScreen.tsx` |
| LogOut | 4 | `components/ClientRace.tsx`, `components/GameMenu.tsx`, `components/LeaveRaceDialog.tsx`, `components/RoomScreens.tsx` |
| Map | 1 | `components/RaceTabs.tsx` |
| MapPin | 3 | `components/HomeScreen.tsx`, `components/RaceHeader.tsx`, `components/WeatherScenarioSelect.tsx` |
| Maximize2 | 1 | `App.tsx` |
| Medal | 2 | `components/FinancePanel.tsx`, `components/HomeScreen.tsx` |
| Menu | 1 | `components/RaceMenu.tsx` |
| MessageCircle | 1 | `components/Rebufo.tsx` |
| Mic | 3 | `components/ChallengePressScreen.tsx`, `components/RadioPanel.tsx`, `components/RadioSettings.tsx` |
| Minus | 1 | `components/PreseasonScreen.tsx` |
| Monitor | 3 | `components/FacilitiesPanel.tsx`, `components/FirstRunScreen.tsx`, `components/SettingsScreen.tsx` |
| Mountain | 1 | `components/HomeScreen.tsx` |
| MousePointerClick | 1 | `components/BottomTelemetryDock.tsx` |
| Navigation | 1 | `components/RaceHeader.tsx` |
| Newspaper | 1 | `components/ChallengeKiosk.tsx` |
| PanelRight | 1 | `App.tsx` |
| Pause | 1 | `components/SpeedControls.tsx` |
| PenLine | 3 | `components/ChallengeStartScreen.tsx`, `components/DriverContractsPanel.tsx`, `components/ReservePanel.tsx` |
| Play | 14 | `components/ClientRace.tsx`, `components/FormationPanel.tsx`, `components/FreeRaceWizard.tsx`, `components/GameMenuScreen.tsx`, `components/HomeScreen.tsx`, `components/LandingPage.tsx`, `components/NewCareerScreen.tsx`, `components/PracticePanel.tsx`, `components/RaceWeekendPanel.tsx`, `components/ReplayScreen.tsx`, `components/ResumeRaceBanner.tsx`, `components/RoomScreens.tsx`, `components/SpeedControls.tsx`, `components/StartLights.tsx` |
| Plus | 2 | `components/PreseasonScreen.tsx`, `components/SponsorsPanel.tsx` |
| PlusCircle | 1 | `components/GameMenuScreen.tsx` |
| Radio | 12 | `components/AiStatusBadge.tsx`, `components/BoxControls.tsx`, `components/ClientRace.tsx`, `components/FirstRunScreen.tsx`, `components/LandingPage.tsx`, `components/PracticeDebrief.tsx`, `components/PracticeSession.tsx`, `components/RaceTabs.tsx`, `components/RadioPanel.tsx`, `components/RightStatsPanel.tsx`, `components/SettingsScreen.tsx`, `components/StartRadioScreen.tsx` |
| RefreshCw | 2 | `components/HomeScreen.tsx`, `components/UpdateNotice.tsx` |
| Repeat2 | 2 | `components/RaceWeekendPanel.tsx`, `components/Rebufo.tsx` |
| Rocket | 1 | `components/HomeScreen.tsx` |
| RotateCcw | 8 | `components/ChallengeEndScreen.tsx`, `components/HelmetEditor.tsx`, `components/HomeScreen.tsx`, `components/PodiumModal.tsx`, `components/RaceMenu.tsx`, `components/ReplayScreen.tsx`, `components/RestartRaceDialog.tsx`, `components/SetupPanel.tsx` |
| RotateCw | 4 | `App.tsx`, `components/HomeScreen.tsx`, `components/LiveryEditor.tsx`, `components/RaceCanvas.tsx` |
| Ruler | 1 | `components/HomeScreen.tsx` |
| Save | 2 | `components/GameMenu.tsx`, `components/RacePlanScreen.tsx` |
| Send | 1 | `components/RadioPanel.tsx` |
| Settings | 4 | `components/FinancePanel.tsx`, `components/GameMenuScreen.tsx`, `components/HomeScreen.tsx`, `components/SetupPanel.tsx` |
| Shield | 5 | `components/FinancePanel.tsx`, `components/FormationPanel.tsx`, `components/HomeScreen.tsx`, `components/RacePlanScreen.tsx`, `components/StartRadioScreen.tsx` |
| ShieldAlert | 2 | `components/D20LuckModal.tsx`, `components/HomeScreen.tsx` |
| ShieldCheck | 2 | `components/FacilitiesPanel.tsx`, `components/SpyPanel.tsx` |
| Siren | 1 | `components/HomeScreen.tsx` |
| SkipForward | 5 | `components/ChallengeStartScreen.tsx`, `components/FormationPanel.tsx`, `components/QualifyingLive.tsx`, `components/RaceWeekendPanel.tsx`, `components/SeasonPresentation.tsx` |
| Smartphone | 2 | `components/Rebufo.tsx`, `components/RotateNotice.tsx` |
| Sparkles | 6 | `components/D20LuckModal.tsx`, `components/FinancePanel.tsx`, `components/HomeScreen.tsx`, `components/PodiumModal.tsx`, `components/SettingsScreen.tsx`, `components/SponsorsPanel.tsx` |
| Sun | 2 | `components/RightStatsPanel.tsx`, `components/WeatherScenarioSelect.tsx` |
| Swords | 1 | `components/BoxControls.tsx` |
| Target | 3 | `components/FinancePanel.tsx`, `components/HomeScreen.tsx`, `components/WeekendSide.tsx` |
| Thermometer | 2 | `components/FormationPanel.tsx`, `components/RightStatsPanel.tsx` |
| Timer | 8 | `components/HomeScreen.tsx`, `components/Leaderboard.tsx`, `components/PracticeDebrief.tsx`, `components/PracticePanel.tsx`, `components/PracticeSession.tsx`, `components/RaceFormatSelect.tsx`, `components/RightStatsPanel.tsx`, `components/WeekendFormatDialog.tsx` |
| Trash2 | 3 | `components/AiModelList.tsx`, `components/RadioSettings.tsx`, `components/SavesScreen.tsx` |
| TrendingDown | 5 | `components/FinancePanel.tsx`, `components/HomeScreen.tsx`, `components/PracticeDebrief.tsx`, `components/PracticePanel.tsx`, `components/RightStatsPanel.tsx` |
| TrendingUp | 4 | `components/FinancePanel.tsx`, `components/HomeScreen.tsx`, `components/PracticeDebrief.tsx`, `components/RacePlanScreen.tsx` |
| Trophy | 4 | `components/FinancePanel.tsx`, `components/GameMenuScreen.tsx`, `components/HomeScreen.tsx`, `components/PodiumModal.tsx` |
| Upload | 1 | `components/SavesScreen.tsx` |
| UserPlus | 2 | `components/FinancePanel.tsx`, `components/StaffPanel.tsx` |
| UserRound | 1 | `components/FreeRaceWizard.tsx` |
| Users | 5 | `components/FinancePanel.tsx`, `components/GameMenuScreen.tsx`, `components/HomeScreen.tsx`, `components/HubHeader.tsx`, `components/RoomScreens.tsx` |
| Volume2 | 1 | `components/SettingsScreen.tsx` |
| Wind | 4 | `components/FacilitiesPanel.tsx`, `components/HomeScreen.tsx`, `components/RightStatsPanel.tsx`, `components/SetupPanel.tsx` |
| Wrench | 6 | `components/BoxControls.tsx`, `components/FacilitiesPanel.tsx`, `components/HomeScreen.tsx`, `components/PitStopSummary.tsx`, `components/PracticeDebrief.tsx`, `components/PracticePanel.tsx` |
| X | 11 | `components/AiModelList.tsx`, `components/ClientRace.tsx`, `components/DnfNotificationModal.tsx`, `components/RaceMenu.tsx`, `components/RadioPanel.tsx`, `components/RadioSettings.tsx`, `components/Rebufo.tsx`, `components/ReplayScreen.tsx`, `components/ResumeRaceBanner.tsx`, `components/RoomScreens.tsx`, `components/WallProposals.tsx` |
| Zap | 10 | `components/BottomTelemetryDock.tsx`, `components/BoxControls.tsx`, `components/D20LuckModal.tsx`, `components/DrsStatusBadge.tsx`, `components/HomeScreen.tsx`, `components/RaceFormatSelect.tsx`, `components/RightStatsPanel.tsx`, `components/SeasonCalendar.tsx`, `components/WallPanel.tsx`, `components/WeekendFormatDialog.tsx` |
| ZoomIn | 1 | `App.tsx` |
| ZoomOut | 1 | `App.tsx` |
