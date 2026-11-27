export const adminEmail = "info.warunasrathnayake@gmail.com";
export const whatsappNumber = "94719540250";
export const registrationSources = ["website", "facebook", "instagram", "whatsapp", "tiktok", "youtube", "ad"];

export function registrationSource(value) {
  return typeof value === "string" && registrationSources.includes(value.toLowerCase())
    ? value.toLowerCase() : "website";
}
