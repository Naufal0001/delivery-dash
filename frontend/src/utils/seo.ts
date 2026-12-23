import type { Language } from "../i18n/LanguageContext";
import type { UserRole } from "../types";

export const APP_NAME = "DeliveryDash";

export type PageSeo = {
  pageTitle: string;
  documentTitle: string;
  description: string;
  canonicalPath: string;
  robots: "index, follow" | "noindex, nofollow";
  ogLocale: "id_ID" | "en_US";
};

function buildSeo(
  pageTitle: string,
  description: string,
  canonicalPath: string,
  robots: PageSeo["robots"],
  lang: Language,
): PageSeo {
  return {
    pageTitle,
    documentTitle: `${pageTitle} — ${APP_NAME}`,
    description,
    canonicalPath,
    robots,
    ogLocale: lang === "id" ? "id_ID" : "en_US",
  };
}

function resolveDashboardSeo(isAdmin: boolean, lang: Language): PageSeo {
  const id = lang === "id";
  if (isAdmin) {
    return buildSeo(
      id ? "Ruang Kontrol IoT" : "IoT Control Room",
      id
        ? "Ruang kontrol IoT DeliveryDash untuk memantau koneksi MQTT, sensor langsung, sesi aktif, dan peringatan sistem."
        : "DeliveryDash IoT control room to monitor MQTT connectivity, live sensors, active sessions, and system alerts.",
      "/dashboard",
      "noindex, nofollow",
      lang,
    );
  }
  return buildSeo(
    "Dashboard",
    id
      ? "Ringkasan sesi bersepeda DeliveryDash, detak jantung, pembakaran kalori, dan aktivitas terbaru Anda."
      : "DeliveryDash cycling session summary, heart rate, calorie burn, and your recent activity.",
    "/dashboard",
    "noindex, nofollow",
    lang,
  );
}

export function resolvePageSeo(
  pathname: string,
  role: UserRole | null,
  lang: Language,
): PageSeo {
  const id = lang === "id";

  if (role === null) {
    return buildSeo(
      id ? "Masuk" : "Sign In",
      id
        ? "Masuk ke DeliveryDash untuk memantau aktivitas bersepeda, sensor IoT (BPM, RPM, berat), riwayat latihan, dan laporan sistem."
        : "Sign in to DeliveryDash to monitor cycling workouts, real-time IoT sensors (BPM, RPM, weight), activity history, and system reports.",
      "/login",
      "index, follow",
      lang,
    );
  }

  const isAdmin = role === "ADMIN";
  const normalizedPath =
    pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

  switch (normalizedPath) {
    case "/dashboard":
      return resolveDashboardSeo(isAdmin, lang);
    case "/sensor/bpm":
      return buildSeo(
        id ? "Monitoring Sensor BPM" : "BPM Sensor Monitoring",
        id
          ? "Pemantauan detak jantung (BPM) secara real-time dan tren zona latihan di DeliveryDash."
          : "Real-time heart rate (BPM) monitoring and workout zone trends in DeliveryDash.",
        "/sensor/bpm",
        "noindex, nofollow",
        lang,
      );
    case "/sensor/rpm":
      return buildSeo(
        id ? "Monitoring Sensor RPM" : "RPM Sensor Monitoring",
        id
          ? "Pemantauan kecepatan kayuhan (RPM) secara real-time dan analisis irama bersepeda di DeliveryDash."
          : "Real-time cadence (RPM) monitoring and cycling pace analysis in DeliveryDash.",
        "/sensor/rpm",
        "noindex, nofollow",
        lang,
      );
    case "/sensor/weight":
      return buildSeo(
        id ? "Monitoring Sensor Berat" : "Weight Sensor Monitoring",
        id
          ? "Pemantauan sensor berat secara real-time dan riwayat pembacaan perangkat IoT di DeliveryDash."
          : "Real-time weight sensor monitoring and IoT device reading history in DeliveryDash.",
        "/sensor/weight",
        "noindex, nofollow",
        lang,
      );
    case "/sensor/all":
      return buildSeo(
        id ? "Semua Sensor" : "All Sensors",
        id
          ? "Pemantauan seluruh sensor IoT (BPM, RPM, dan berat) secara real-time di DeliveryDash."
          : "Real-time monitoring of all IoT sensors (BPM, RPM, and weight) in DeliveryDash.",
        "/sensor/all",
        "noindex, nofollow",
        lang,
      );
    case "/control":
      return isAdmin
        ? buildSeo(
            id ? "Kontrol Buzzer" : "Buzzer Control",
            id
              ? "Pengaturan dan perintah buzzer perangkat IoT DeliveryDash melalui MQTT."
              : "DeliveryDash IoT device buzzer settings and remote MQTT control.",
            "/control",
            "noindex, nofollow",
            lang,
          )
        : resolveDashboardSeo(isAdmin, lang);
    case "/report":
      return isAdmin
        ? buildSeo(
            id ? "Laporan & Pengolahan Data" : "Data Reports & Processing",
            id
              ? "Laporan data sensor IoT, ekspor PDF/CSV, dan impor data sistem di DeliveryDash."
              : "IoT sensor data reports, PDF/CSV export, and system data import in DeliveryDash.",
            "/report",
            "noindex, nofollow",
            lang,
          )
        : buildSeo(
            id ? "Laporan Data Pribadi" : "Personal Data Report",
            id
              ? "Ringkasan laporan latihan pribadi dan ekspor data bersepeda Anda di DeliveryDash."
              : "Your personal cycling report summary and workout data export in DeliveryDash.",
            "/report",
            "noindex, nofollow",
            lang,
          );
    case "/admin":
      return isAdmin
        ? buildSeo(
            id ? "Panel Admin" : "Admin Panel",
            id
              ? "Pengelolaan pengguna, kartu RFID, sesi latihan, dan log sistem DeliveryDash."
              : "Manage users, RFID cards, workout sessions, and system logs in DeliveryDash.",
            "/admin",
            "noindex, nofollow",
            lang,
          )
        : resolveDashboardSeo(isAdmin, lang);
    case "/history":
      return !isAdmin
        ? buildSeo(
            id ? "Riwayat Aktivitas" : "Activity History",
            id
              ? "Daftar riwayat sesi bersepeda, durasi, jarak, dan kalori Anda di DeliveryDash."
              : "Your cycling session history, duration, distance, and calories in DeliveryDash.",
            "/history",
            "noindex, nofollow",
            lang,
          )
        : resolvePageSeo("/admin", role, lang);
    case "/calculator":
      return buildSeo(
        id ? "Kalkulator Kalori" : "Calorie Calculator",
        id
          ? "Estimasi durasi bersepeda berdasarkan target kalori, rata-rata BPM, dan profil pengguna."
          : "Estimate ride time using a calorie target, average heart rate, and rider profile.",
        "/calculator",
        "noindex, nofollow",
        lang,
      );
    case "/profile":
      return !isAdmin
        ? buildSeo(
            id ? "Profil Saya" : "My Profile",
            id
              ? "Kelola data profil pengendara, berat badan, tinggi badan, dan keamanan akun DeliveryDash."
              : "Manage rider profile, body metrics, and account security in DeliveryDash.",
            "/profile",
            "noindex, nofollow",
            lang,
          )
        : resolveDashboardSeo(isAdmin, lang);
    default:
      return resolveDashboardSeo(isAdmin, lang);
  }
}

function upsertMeta(
  attr: "name" | "property",
  key: string,
  content: string,
): void {
  const selector = `meta[${attr}="${key}"]`;
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href: string): void {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  link.setAttribute("href", href);
}

export function applyPageSeo(seo: PageSeo): void {
  if (typeof document === "undefined") return;

  document.title = seo.documentTitle;

  const canonicalUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${seo.canonicalPath}`
      : seo.canonicalPath;

  upsertMeta("name", "description", seo.description);
  upsertMeta("name", "robots", seo.robots);
  upsertMeta("property", "og:title", seo.documentTitle);
  upsertMeta("property", "og:description", seo.description);
  upsertMeta("property", "og:locale", seo.ogLocale);
  upsertMeta("property", "og:url", canonicalUrl);
  upsertMeta("name", "twitter:title", seo.documentTitle);
  upsertMeta("name", "twitter:description", seo.description);
  upsertCanonical(canonicalUrl);
}
