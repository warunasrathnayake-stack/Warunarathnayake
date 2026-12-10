import { containsProviderMediaId, graph } from "./whatsapp-cloud.mjs";

// Keep the complete Server Action request below the app's default body limit.
export const imageLimit = 768 * 1024;

export async function mediaKind(file,{ imageOnly = false } = {}) {
  if (!(file instanceof File) || !file.size || file.size > imageLimit) return null;
  const bytes = new Uint8Array(await file.slice(0,8).arrayBuffer());
  if (file.type === "image/jpeg" && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image";
  if (file.type === "image/png" && bytes.join(",") === "137,80,78,71,13,10,26,10") return "image";
  if (!imageOnly && file.type === "application/pdf" && new TextDecoder().decode(bytes.subarray(0,5)) === "%PDF-") return "document";
  return null;
}

export async function uploadMedia(config,file,fetcher) {
  const request = new FormData();
  request.append("messaging_product","whatsapp");
  request.append("file",file,file.name.replace(/[^a-z0-9._-]/gi,"_").slice(0,120) || "attachment");
  const response = await graph(config,config.phoneId+"/media",{ method:"POST",body:request },fetcher);
  return response.ok && containsProviderMediaId(response.data?.id) ? response.data.id : null;
}
