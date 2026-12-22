import type { Language } from "../i18n/LanguageContext"

export const defaultHighRpm = 110 * 23.2

export function rollerRange(value: number, high: number, lang: Language) {
  const id = lang === "id"
  // Scale both wheel thresholds (30 and 110 RPM) by the configured roller ratio.
  if (value >= high)
    return { cls: "bpm-range-pill--warn", label: id ? "Putaran Tinggi" : "High RPM" }
  if (value < high * (30 / 110))
    return { cls: "bpm-range-pill--warn", label: id ? "Putaran Rendah" : "Low RPM" }
  return { cls: "bpm-range-pill--ok", label: id ? "Putaran Normal" : "Normal RPM" }
}
