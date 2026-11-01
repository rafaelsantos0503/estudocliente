import { apiFetch } from "@/lib/http"

type UploadVariant = {
  url: string
  key: string
}

type UploadResponse = {
  full: UploadVariant
  thumb: UploadVariant
}

const readFileAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error("Falha ao ler o arquivo."))
    reader.onload = () => resolve(String(reader.result ?? ""))
    reader.readAsDataURL(file)
  })

const extractBase64 = (dataUrl: string) => {
  const marker = "base64,"
  if (!dataUrl) throw new Error("Arquivo invalido.")
  if (!dataUrl.includes(marker)) return dataUrl
  const base64 = dataUrl.split(marker).pop()
  if (!base64) throw new Error("Arquivo invalido.")
  return base64
}

const guessContentType = (fileName: string) => {
  const ext = fileName.split(".").pop()?.toLowerCase()
  if (!ext) return undefined
  if (ext === "png") return "image/png"
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg"
  if (ext === "webp") return "image/webp"
  if (ext === "heic") return "image/heic"
  if (ext === "heif") return "image/heif"
  if (ext === "gif") return "image/gif"
  if (ext === "svg") return "image/svg+xml"
  return undefined
}

export const uploadAdminImage = async (file: File, folder: string): Promise<UploadResponse> => {
  const dataUrl = await readFileAsDataUrl(file)
  const base64 = extractBase64(dataUrl)
  const contentType = file.type || guessContentType(file.name)
  if (!contentType) {
    throw new Error("Tipo de arquivo invalido.")
  }

  return apiFetch<UploadResponse>("/admin/uploads", {
    method: "POST",
    body: JSON.stringify({
      file_name: file.name,
      content_type: contentType,
      data_base64: base64,
      folder,
    }),
  })
}
