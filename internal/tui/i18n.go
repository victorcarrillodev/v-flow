package tui

// Locale represents supported TUI languages.
type Locale string

const (
	LocaleEN Locale = "en"
	LocaleES Locale = "es"
)

type dict map[string]string

var translations = map[Locale]dict{
	LocaleEN: {
		"title":        "V-Flow Mission Control TUI",
		"tab_projects": "1 Projects",
		"tab_tasks":    "2 Executions/Tasks",
		"tab_approval": "3 Approvals",
		"tab_agents":   "4 Agents",
		"tab_caps":     "5 Capabilities",
		"tab_audit":    "6 Audit",
		"empty":        "No items found.",
		"help_bar":     "1-6 views · h/j/k/l move · Tab pane · / filter · r refresh · D detect · a approve · x reject · t trust · d scan · L lang · ? help · q quit",
		"help_title":   "Keyboard Shortcuts",
		"pending":      "pending approvals",
		"filter":       "Filter",
		"detail":       "Details",
		"live_logs":    "Live Events",
		"approved_msg": "Approval granted",
		"rejected_msg": "Approval rejected",
		"trusted_msg":  "Capability trusted",
		"scanned_msg":  "Discovery scan triggered",
		"detected_msg": "Agents detected",
	},
	LocaleES: {
		"title":        "V-Flow Centro de Control TUI",
		"tab_projects": "1 Proyectos",
		"tab_tasks":    "2 Ejecuciones/Tareas",
		"tab_approval": "3 Aprobaciones",
		"tab_agents":   "4 Agentes",
		"tab_caps":     "5 Capacidades",
		"tab_audit":    "6 Auditoría",
		"empty":        "Sin elementos.",
		"help_bar":     "1-6 vistas · h/j/k/l mover · Tab panel · / filtrar · r actualizar · D detectar · a aprobar · x rechazar · t confiar · d escanear · L idioma · ? ayuda · q salir",
		"help_title":   "Atajos de teclado",
		"pending":      "aprobaciones pendientes",
		"filter":       "Filtro",
		"detail":       "Detalle",
		"live_logs":    "Eventos en vivo",
		"approved_msg": "Aprobación concedida",
		"rejected_msg": "Aprobación rechazada",
		"trusted_msg":  "Capacidad confiada",
		"scanned_msg":  "Escaneo de descubrimiento ejecutado",
		"detected_msg": "Agentes detectados",
	},
}

func tr(locale Locale, key string) string {
	if d, ok := translations[locale]; ok {
		if v, exists := d[key]; exists {
			return v
		}
	}
	return key
}
